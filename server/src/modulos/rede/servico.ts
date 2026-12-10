import { type Kysely, sql } from "kysely";
import type { BancoDeDados, Perfil, StatusConta } from "../../db/tipos";
import { erroValidacao } from "../../shared/erros";

type Banco = Kysely<BancoDeDados>;

/** Trava de segurança para percursos na rede (bem acima de qualquer rede real). */
const PROFUNDIDADE_MAXIMA = 1000;

/**
 * Confere se `indicadorId` pode ser o indicador da conta `contaId`:
 * precisa ser um consultor ativo, não pode ser a própria conta e não pode criar ciclo
 * (a conta não pode estar acima do novo indicador na rede).
 */
export const validarIndicador = async (db: Banco, a: { contaId: string | null; perfil: Perfil; indicadorId: string | null }) => {
    // sem indicador: consultor no topo da rede, ou investidor direto da ELEV (aportes sem comissão)
    if (a.indicadorId === null) return;
    if (a.perfil === "admin") throw erroValidacao({ indicadorId: "Administradores não entram na rede." });
    if (a.contaId && a.indicadorId === a.contaId) throw erroValidacao({ indicadorId: "Uma conta não pode indicar a si mesma." });

    const indicador = await db.selectFrom("usuarios").select(["id", "perfil", "status"]).where("id", "=", a.indicadorId).executeTakeFirst();
    if (!indicador || indicador.perfil !== "consultor") throw erroValidacao({ indicadorId: "O indicador precisa ser um consultor." });
    if (indicador.status !== "ativo") throw erroValidacao({ indicadorId: "O indicador precisa estar com a conta ativa." });

    if (a.contaId) {
        const acima = await ascendentes(db, a.indicadorId, PROFUNDIDADE_MAXIMA);
        if (acima.some((c) => c.id === a.contaId)) {
            throw erroValidacao({ indicadorId: "Esse vínculo criaria um ciclo na rede (a conta já está acima desse consultor)." });
        }
    }
};

/** Sobe a rede a partir de um consultor (sem incluí-lo): [indicador, indicador do indicador, ...]. */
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
        if (!acima || acima.perfil !== "consultor") break;
        cadeia.push({ id: acima.id, nome: acima.nome });
        vistos.add(acima.id);
        atual = acima;
    }
    return cadeia;
};

export type NoRede = {
    id: string;
    nome: string;
    nivel: number;
    status: StatusConta;
    indicacoesDiretas: number;
    filhos: NoRede[];
};

export type Rede = {
    estatisticas: { indicacoesDiretas: number; totalConsultores: number; profundidade: number };
    arvore: NoRede[];
};

type Linha = { id: string; nome: string; status: StatusConta; indicador_id: string | null; nivel: number };

/** Na rede completa (administração), "indicações diretas" conta os consultores do topo. */
const montarArvore = (linhas: Linha[]): Rede => {
    const nos = new Map<string, NoRede>(linhas.map((l) => [l.id, { id: l.id, nome: l.nome, nivel: l.nivel, status: l.status, indicacoesDiretas: 0, filhos: [] }]));
    const topo: NoRede[] = [];
    for (const l of linhas) {
        const no = nos.get(l.id)!;
        const pai = l.nivel === 1 ? undefined : l.indicador_id ? nos.get(l.indicador_id) : undefined;
        if (pai) {
            pai.filhos.push(no);
            pai.indicacoesDiretas++;
        } else topo.push(no);
    }
    return {
        estatisticas: {
            indicacoesDiretas: topo.length,
            totalConsultores: linhas.length,
            profundidade: linhas.reduce((m, l) => Math.max(m, l.nivel), 0),
        },
        arvore: topo,
    };
};

/**
 * Rede de consultores abaixo de `raizId`, com o nível relativo a quem está vendo
 * (indicados diretos = nível 1). Só nome, nível e status: CPF e documentos ficam na área administrativa.
 * Consulta recursiva (WITH RECURSIVE), igual no SQLite e no Postgres.
 */
export const redeDe = async (db: Banco, raizId: string): Promise<Rede> => {
    const { rows } = await sql<Linha>`
        with recursive arvore (id, nivel) as (
            select id, 1 from usuarios where perfil = 'consultor' and indicador_id = ${raizId}
            union all
            select u.id, a.nivel + 1 from usuarios u join arvore a on u.indicador_id = a.id
            where u.perfil = 'consultor' and a.nivel < ${PROFUNDIDADE_MAXIMA}
        )
        select u.id, u.nome, u.status, u.indicador_id, a.nivel
        from arvore a join usuarios u on u.id = a.id
        order by a.nivel, u.nome`.execute(db);
    return montarArvore(rows);
};

/** Rede completa (administração): começa nos consultores sem indicador. */
export const redeCompleta = async (db: Banco): Promise<Rede> => {
    const { rows } = await sql<Linha>`
        with recursive arvore (id, nivel) as (
            select c.id, 1 from usuarios c
            where c.perfil = 'consultor' and (
                c.indicador_id is null
                or not exists (select 1 from usuarios p where p.id = c.indicador_id and p.perfil = 'consultor')
            )
            union all
            select u.id, a.nivel + 1 from usuarios u join arvore a on u.indicador_id = a.id
            where u.perfil = 'consultor' and a.nivel < ${PROFUNDIDADE_MAXIMA}
        )
        select u.id, u.nome, u.status, u.indicador_id, a.nivel
        from arvore a join usuarios u on u.id = a.id
        order by a.nivel, u.nome`.execute(db);
    return montarArvore(rows);
};
