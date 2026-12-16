import { type Kysely, sql } from "kysely";
import type { BancoDeDados, Perfil, StatusConta } from "../../db/tipos";
import { erroValidacao } from "../../shared/erros";

type Banco = Kysely<BancoDeDados>;

/** Trava de segurança para percursos na rede (bem acima de qualquer rede real). */
const PROFUNDIDADE_MAXIMA = 1000;

/**
 * Confere se `indicadorId` pode ser o indicador da conta `contaId`:
 * precisa ser um consultor ou administrador ativo (o admin é indicador de quem entra pelo link geral e
 * recebe comissão como um consultor), não pode ser a própria conta e não pode criar ciclo
 * (a conta não pode estar acima do novo indicador na rede).
 */
export const validarIndicador = async (db: Banco, a: { contaId: string | null; perfil: Perfil; indicadorId: string | null }) => {
    // sem indicador: consultor no topo da rede, ou investidor direto da ELEV (aportes sem comissão)
    if (a.indicadorId === null) return;
    if (a.perfil === "admin") throw erroValidacao({ indicadorId: "Administradores não entram na rede." });
    if (a.contaId && a.indicadorId === a.contaId) throw erroValidacao({ indicadorId: "Uma conta não pode indicar a si mesma." });

    const indicador = await db.selectFrom("usuarios").select(["id", "perfil", "status"]).where("id", "=", a.indicadorId).executeTakeFirst();
    if (!indicador || indicador.perfil === "usuario") throw erroValidacao({ indicadorId: "O indicador precisa ser um consultor ou administrador." });
    if (indicador.status !== "ativo") throw erroValidacao({ indicadorId: "O indicador precisa estar com a conta ativa." });

    if (a.contaId) {
        const acima = await ascendentes(db, a.indicadorId, PROFUNDIDADE_MAXIMA);
        if (acima.some((c) => c.id === a.contaId)) {
            throw erroValidacao({ indicadorId: "Esse vínculo criaria um ciclo na rede (a conta já está acima desse consultor)." });
        }
    }
};

/** Sobe a rede a partir de um consultor (sem incluí-lo): [indicador, indicador do indicador, ...]. O admin entra (é o topo: não tem indicador). */
export const ascendentes = async (db: Banco, consultorId: string, limite: number) => {
    const cadeia: { id: string; nome: string }[] = [];
    let atual = await db.selectFrom("usuarios").select(["indicador_id"]).where("id", "=", consultorId).executeTakeFirst();
    const vistos = new Set([consultorId]);
    while (atual?.indicador_id && cadeia.length < limite && !vistos.has(atual.indicador_id)) {
        const acima = await db
            .selectFrom("usuarios")
            .select(["id", "nome", "perfil", "indicador_id"])
            .where("id", "=", atual.indicador_id)
            .executeTakeFirst();
        if (!acima || acima.perfil === "usuario") break;
        cadeia.push({ id: acima.id, nome: acima.nome });
        vistos.add(acima.id);
        atual = acima;
    }
    return cadeia;
};

/** `em_analise`: cadastro enviado pelo link e ainda não aprovado pelo administrador (não é conta). */
export type StatusNo = StatusConta | "em_analise";

export type NoRede = {
    id: string;
    nome: string;
    /** "usuario" = investidor (sempre folha da árvore); "consultor" pode ter indicados abaixo; "admin" só na rede completa, como raiz. */
    perfil: "consultor" | "usuario" | "admin";
    nivel: number;
    status: StatusNo;
    indicacoesDiretas: number;
    filhos: NoRede[];
};

export type Rede = {
    estatisticas: { indicacoesDiretas: number; totalConsultores: number; totalInvestidores: number; emAnalise: number; profundidade: number };
    arvore: NoRede[];
};

type Linha = { id: string; nome: string; perfil: NoRede["perfil"]; status: StatusNo; indicador_id: string | null; nivel: number };

/**
 * Monta a árvore a partir das linhas na ordem em que chegam (a ordem dos filhos segue a das linhas).
 * Na rede completa (administração), "indicações diretas" conta os consultores do topo.
 */
const montarArvore = (linhas: Linha[]): Rede => {
    const nos = new Map<string, NoRede>(
        linhas.map((l) => [l.id, { id: l.id, nome: l.nome, perfil: l.perfil, nivel: l.nivel, status: l.status, indicacoesDiretas: 0, filhos: [] }]),
    );
    const topo: NoRede[] = [];
    for (const l of linhas) {
        const no = nos.get(l.id)!;
        const pai = l.nivel === 1 ? undefined : l.indicador_id ? nos.get(l.indicador_id) : undefined;
        if (pai) {
            pai.filhos.push(no);
            pai.indicacoesDiretas++;
        } else topo.push(no);
    }
    const contas = linhas.filter((l) => l.status !== "em_analise");
    return {
        estatisticas: {
            indicacoesDiretas: topo.length,
            totalConsultores: contas.filter((l) => l.perfil === "consultor").length,
            totalInvestidores: contas.filter((l) => l.perfil === "usuario").length,
            emAnalise: linhas.length - contas.length,
            profundidade: linhas.reduce((m, l) => Math.max(m, l.nivel), 0),
        },
        arvore: topo,
    };
};

/**
 * Rede abaixo de `raizId`, com o nível relativo a quem está vendo (indicados diretos = nível 1):
 * os consultores (que podem ter indicados), os investidores de cada um (folhas) e os cadastros
 * enviados pelo link de cada um que ainda esperam aprovação ("em_analise").
 * Só nome, nível e status: CPF e documentos ficam na área administrativa.
 * Consulta recursiva (WITH RECURSIVE), igual no SQLite e no Postgres.
 */
export const redeDe = async (db: Banco, raizId: string): Promise<Rede> => {
    const { rows: consultores } = await sql<Omit<Linha, "perfil">>`
        with recursive arvore (id, nivel) as (
            select id, 1 from usuarios where perfil = 'consultor' and indicador_id = ${raizId}
            union all
            select u.id, a.nivel + 1 from usuarios u join arvore a on u.indicador_id = a.id
            where u.perfil = 'consultor' and a.nivel < ${PROFUNDIDADE_MAXIMA}
        )
        select u.id, u.nome, u.status, u.indicador_id, a.nivel
        from arvore a join usuarios u on u.id = a.id
        order by a.nivel, u.nome`.execute(db);

    // quem pode ter investidores e cadastros pendurados: quem está vendo (nível 0) e cada consultor da rede
    const nivelDe = new Map<string, number>([[raizId, 0], ...consultores.map((c) => [c.id, c.nivel] as const)]);
    const donos = [...nivelDe.keys()];
    const investidores = await db
        .selectFrom("usuarios")
        .select(["id", "nome", "status", "indicador_id"])
        .where("perfil", "=", "usuario")
        .where("indicador_id", "in", donos)
        .orderBy("nome")
        .execute();
    const pendentes = await db
        .selectFrom("solicitacoes_cadastro")
        .select(["id", "nome", "perfil_solicitado", "indicador_id"])
        .where("status", "=", "pendente")
        .where("indicador_id", "in", donos)
        .orderBy("nome")
        .execute();

    const abaixoDe = (indicadorId: string | null) => (nivelDe.get(indicadorId!) ?? 0) + 1;
    return montarArvore([
        ...consultores.map((c) => ({ ...c, perfil: "consultor" as const })),
        ...investidores.map((i) => ({ ...i, perfil: "usuario" as const, nivel: abaixoDe(i.indicador_id) })),
        ...pendentes.map((p) => ({
            id: p.id,
            nome: p.nome,
            perfil: p.perfil_solicitado === "consultor" ? ("consultor" as const) : ("usuario" as const),
            status: "em_analise" as const,
            indicador_id: p.indicador_id,
            nivel: abaixoDe(p.indicador_id),
        })),
    ]);
};

/**
 * Rede completa (administração): consultores a partir do topo. Um admin que é indicador de alguém (link geral)
 * entra como raiz, com os consultores dele abaixo. Os investidores a tela do admin busca à parte.
 */
export const redeCompleta = async (db: Banco): Promise<Rede> => {
    const { rows } = await sql<Linha>`
        with recursive arvore (id, nivel) as (
            select c.id, 1 from usuarios c
            where (c.perfil = 'admin' and exists (select 1 from usuarios f where f.indicador_id = c.id))
               or (c.perfil = 'consultor' and (
                    c.indicador_id is null
                    or not exists (select 1 from usuarios p where p.id = c.indicador_id and p.perfil in ('consultor', 'admin'))
               ))
            union all
            select u.id, a.nivel + 1 from usuarios u join arvore a on u.indicador_id = a.id
            where u.perfil = 'consultor' and a.nivel < ${PROFUNDIDADE_MAXIMA}
        )
        select u.id, u.nome, u.perfil, u.status, u.indicador_id, a.nivel
        from arvore a join usuarios u on u.id = a.id
        order by a.nivel, u.nome`.execute(db);
    return montarArvore(rows);
};
