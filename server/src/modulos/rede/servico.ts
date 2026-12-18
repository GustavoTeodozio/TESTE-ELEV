import { type Kysely, sql } from "kysely";
import type { BancoDeDados, Perfil, StatusConta } from "../../db/tipos";
import { erroValidacao } from "../../shared/erros";
import { nomeNaRede } from "../../shared/nomes";

type Banco = Kysely<BancoDeDados>;

/** Trava de segurança para percursos na rede (bem acima de qualquer rede real). */
const PROFUNDIDADE_MAXIMA = 1000;

/**
 * Confere se `indicadorId` pode ser o indicador da conta `contaId`:
 * precisa ser uma conta ativa (perfil único: toda conta indica; o admin é indicador de quem entra pelo link geral e
 * recebe comissão como qualquer conta), não pode ser a própria conta e não pode criar ciclo
 * (a conta não pode estar acima do novo indicador na rede).
 */
export const validarIndicador = async (db: Banco, a: { contaId: string | null; perfil: Perfil; indicadorId: string | null }) => {
    // sem indicador: conta direta da ELEV, no topo da rede (os aportes dela não geram comissão)
    if (a.indicadorId === null) return;
    if (a.perfil === "admin") throw erroValidacao({ indicadorId: "Administradores não entram na rede." });
    if (a.contaId && a.indicadorId === a.contaId) throw erroValidacao({ indicadorId: "Uma conta não pode indicar a si mesma." });

    const indicador = await db.selectFrom("usuarios").select(["id", "perfil", "status"]).where("id", "=", a.indicadorId).executeTakeFirst();
    if (!indicador) throw erroValidacao({ indicadorId: "Indicador não encontrado." });
    if (indicador.status !== "ativo") throw erroValidacao({ indicadorId: "O indicador precisa estar com a conta ativa." });

    if (a.contaId) {
        const acima = await ascendentes(db, a.indicadorId, PROFUNDIDADE_MAXIMA);
        if (acima.some((c) => c.id === a.contaId)) {
            throw erroValidacao({ indicadorId: "Esse vínculo criaria um ciclo na rede (a conta já está acima dessa pessoa)." });
        }
    }
};

/** Sobe a rede a partir de uma conta (sem incluí-la): [indicador, indicador do indicador, ...]. O admin entra (é o topo: não tem indicador). */
export const ascendentes = async (db: Banco, contaId: string, limite: number) => {
    const cadeia: { id: string; nome: string }[] = [];
    let atual = await db.selectFrom("usuarios").select(["indicador_id"]).where("id", "=", contaId).executeTakeFirst();
    const vistos = new Set([contaId]);
    while (atual?.indicador_id && cadeia.length < limite && !vistos.has(atual.indicador_id)) {
        const acima = await db
            .selectFrom("usuarios")
            .select(["id", "nome", "perfil", "indicador_id"])
            .where("id", "=", atual.indicador_id)
            .executeTakeFirst();
        if (!acima) break;
        cadeia.push({ id: acima.id, nome: nomeNaRede(acima.perfil, acima.nome) }); // admin = ELEV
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
    /** "usuario" = conta comum (investe e pode ter indicados abaixo); "admin" só na rede completa, como raiz. */
    perfil: "usuario" | "admin";
    nivel: number;
    status: StatusNo;
    indicacoesDiretas: number;
    filhos: NoRede[];
};

export type Rede = {
    estatisticas: { indicacoesDiretas: number; totalContas: number; emAnalise: number; profundidade: number };
    arvore: NoRede[];
};

type Linha = { id: string; nome: string; perfil: NoRede["perfil"]; status: StatusNo; indicador_id: string | null; nivel: number };

/**
 * Monta a árvore a partir das linhas na ordem em que chegam (a ordem dos filhos segue a das linhas).
 * Na rede completa (administração), "indicações diretas" conta as contas do topo.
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
            totalContas: contas.filter((l) => l.perfil === "usuario").length,
            emAnalise: linhas.length - contas.length,
            profundidade: linhas.reduce((m, l) => Math.max(m, l.nivel), 0),
        },
        arvore: topo,
    };
};

/**
 * Rede abaixo de `raizId`, com o nível relativo a quem está vendo (indicados diretos = nível 1):
 * todas as contas indicadas, em qualquer nível, e os cadastros enviados pelo link de cada uma
 * que ainda esperam aprovação ("em_analise").
 * Só nome, nível e status: CPF e documentos ficam na área administrativa.
 * Consulta recursiva (WITH RECURSIVE), igual no SQLite e no Postgres.
 */
export const redeDe = async (db: Banco, raizId: string): Promise<Rede> => {
    const { rows: contas } = await sql<Omit<Linha, "perfil">>`
        with recursive arvore (id, nivel) as (
            select id, 1 from usuarios where perfil = 'usuario' and indicador_id = ${raizId}
            union all
            select u.id, a.nivel + 1 from usuarios u join arvore a on u.indicador_id = a.id
            where u.perfil = 'usuario' and a.nivel < ${PROFUNDIDADE_MAXIMA}
        )
        select u.id, u.nome, u.status, u.indicador_id, a.nivel
        from arvore a join usuarios u on u.id = a.id
        order by a.nivel, u.nome`.execute(db);

    // cadastros pendurados em quem está vendo (nível 0) ou em qualquer conta da rede
    const nivelDe = new Map<string, number>([[raizId, 0], ...contas.map((c) => [c.id, c.nivel] as const)]);
    const pendentes = await db
        .selectFrom("solicitacoes_cadastro")
        .select(["id", "nome", "indicador_id"])
        .where("status", "=", "pendente")
        .where("indicador_id", "in", [...nivelDe.keys()])
        .orderBy("nome")
        .execute();

    return montarArvore([
        ...contas.map((c) => ({ ...c, perfil: "usuario" as const })),
        ...pendentes.map((p) => ({
            id: p.id,
            nome: p.nome,
            perfil: "usuario" as const,
            status: "em_analise" as const,
            indicador_id: p.indicador_id,
            nivel: (nivelDe.get(p.indicador_id!) ?? 0) + 1,
        })),
    ]);
};

/**
 * Rede completa (administração): as contas a partir do topo, logo abaixo da ELEV. Admin não aparece na árvore:
 * quem tem um admin como indicador (contas antigas do link geral) fica no topo, junto com as contas sem indicador.
 */
export const redeCompleta = async (db: Banco): Promise<Rede> => {
    const { rows } = await sql<Linha>`
        with recursive arvore (id, nivel) as (
            select c.id, 1 from usuarios c
            where c.perfil = 'usuario' and (
                c.indicador_id is null
                or not exists (select 1 from usuarios p where p.id = c.indicador_id and p.perfil = 'usuario')
            )
            union all
            select u.id, a.nivel + 1 from usuarios u join arvore a on u.indicador_id = a.id
            where u.perfil = 'usuario' and a.nivel < ${PROFUNDIDADE_MAXIMA}
        )
        select u.id, u.nome, u.perfil, u.status, u.indicador_id, a.nivel
        from arvore a join usuarios u on u.id = a.id
        order by a.nivel, u.nome`.execute(db);
    return montarArvore(rows);
};
