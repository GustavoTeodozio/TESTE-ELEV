import { z } from "zod";
import type { Contexto, UsuarioSessao } from "../../contexto";
import type { Db } from "../../db/conexao";
import type { TabelaLotes, TipoLote } from "../../db/tipos";
import { auditar } from "../../shared/auditoria";
import { conflito, ehViolacaoUnica, erroValidacao, naoEncontrado } from "../../shared/erros";
import { novoId } from "../../shared/ids";
import { agoraIso, hojeIso, somarMeses } from "../../shared/tempo";
import { validar } from "../../shared/validacao";

/**
 * Lotes da carteira coletiva. O investidor vê os lotes abertos do ciclo vigente (o mais recente que já começou),
 * só quando eles somam 100%. O administrador abre lotes, edita descrição e status e ajusta os percentuais.
 */

export const TIPOS_LOTE: Record<TipoLote, string> = { AU: "Ouro", AUTO: "Veículos", MOBI: "Maquinário", IMB: "Imóveis" };
const CEM_POR_CENTO = 10_000;

/** "2026-12" → "LOTE AU 1226" */
export const codigoDoLote = (tipo: TipoLote, ciclo: string) => `LOTE ${tipo} ${ciclo.slice(5, 7)}${ciclo.slice(2, 4)}`;
const cicloAtual = (hoje = hojeIso()) => hoje.slice(0, 7);
const proximoCiclo = (hoje = hojeIso()) => somarMeses(`${cicloAtual(hoje)}-01`, 1).slice(0, 7);

const paraTela = (l: TabelaLotes) => ({
    id: l.id,
    tipo: l.tipo,
    rotulo: TIPOS_LOTE[l.tipo],
    ciclo: l.ciclo,
    codigo: l.codigo,
    descricao: l.descricao,
    percentualBps: l.percentual_bps,
    status: l.status,
});
const ORDEM: TipoLote[] = ["AU", "AUTO", "MOBI", "IMB"];
const ordenar = <T extends { tipo: TipoLote }>(xs: T[]) => [...xs].sort((a, b) => ORDEM.indexOf(a.tipo) - ORDEM.indexOf(b.tipo));

/** Ciclo vigente: o mais recente com lote aberto que já começou (até o mês atual). */
const cicloVigente = async (db: Db, hoje = hojeIso()) =>
    (await db.selectFrom("lotes").select("ciclo").where("status", "=", "aberto").where("ciclo", "<=", cicloAtual(hoje)).orderBy("ciclo", "desc").executeTakeFirst())?.ciclo ?? null;

/** Para qualquer pessoa logada: a carteira do ciclo vigente, se fechar 100%. */
export const carteiraVigente = async (ctx: Contexto) => {
    const ciclo = await cicloVigente(ctx.db);
    if (!ciclo) return { ciclo: null, lotes: [] };
    const lotes = await ctx.db.selectFrom("lotes").selectAll().where("ciclo", "=", ciclo).where("status", "=", "aberto").execute();
    const soma = lotes.reduce((s, l) => s + l.percentual_bps, 0);
    if (soma !== CEM_POR_CENTO) return { ciclo, lotes: [] };
    return { ciclo, lotes: ordenar(lotes.map(paraTela)).filter((l) => l.percentualBps > 0) };
};

/** Capital em contratos ativos (toda a carteira coletiva). */
const capitalAtivo = async (db: Db, hoje = hojeIso()) => {
    const linhas = await db.selectFrom("aportes_simulados").select("principal_centavos").where("data_aporte", "<=", hoje).where("vencimento", ">", hoje).where("status", "=", "ativo").execute();
    return linhas.reduce((s, a) => s + a.principal_centavos, 0);
};

/** Tela do administrador: lotes de um ciclo (o vigente, por padrão), os ciclos que existem e os números do topo. */
export const lotesDoAdmin = async (ctx: Contexto, cicloPedido?: string) => {
    const ciclos = (await ctx.db.selectFrom("lotes").select("ciclo").distinct().orderBy("ciclo", "desc").execute()).map((c) => c.ciclo);
    const ciclo = cicloPedido && /^\d{4}-\d{2}$/.test(cicloPedido) ? cicloPedido : ((await cicloVigente(ctx.db)) ?? ciclos[0] ?? cicloAtual());
    const lotes = await ctx.db.selectFrom("lotes").selectAll().where("ciclo", "=", ciclo).execute();
    const abertos = lotes.filter((l) => l.status === "aberto");
    return {
        ciclo,
        ciclos: [...new Set([cicloAtual(), proximoCiclo(), ...ciclos, ciclo])].sort().reverse(),
        lotes: ordenar(lotes.map(paraTela)),
        resumo: {
            abertos: abertos.length,
            somaBps: abertos.reduce((s, l) => s + l.percentual_bps, 0),
            capitalAtivoCentavos: await capitalAtivo(ctx.db),
            proximoCiclo: proximoCiclo(),
        },
    };
};

const cicloValido = z
    .string({ error: "Informe o ciclo." })
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Ciclo inválido (mês/ano).")
    .refine((c) => c >= "2024-01" && c <= somarMeses(hojeIso(), 24).slice(0, 7), "Ciclo fora do intervalo aceito.");
const descricao = z.string().trim().max(280, "Descrição muito longa (até 280 caracteres).").optional().transform((v) => v || null);

const EsquemaNovo = z.object({
    tipo: z.enum(ORDEM as [TipoLote, ...TipoLote[]], { error: "Escolha o tipo de ativo." }),
    ciclo: cicloValido,
    descricao,
});

/** Abre um lote (com 0%: o administrador redistribui os percentuais em seguida). */
export const criarLote = async (ctx: Contexto, eu: UsuarioSessao, corpo: unknown) => {
    const d = validar(EsquemaNovo, corpo);
    const agora = agoraIso();
    const lote: TabelaLotes = {
        id: novoId(),
        tipo: d.tipo,
        ciclo: d.ciclo,
        codigo: codigoDoLote(d.tipo, d.ciclo),
        descricao: d.descricao,
        percentual_bps: 0,
        status: "aberto",
        criado_por: eu.id,
        criado_em: agora,
        atualizado_em: agora,
    };
    try {
        await ctx.db.insertInto("lotes").values(lote).execute();
    } catch (e) {
        if (ehViolacaoUnica(e)) throw conflito("lote_existe", `Já existe o ${lote.codigo} neste ciclo.`);
        throw e;
    }
    await auditar(ctx.db, { atorId: eu.id, acao: "lote.criado", alvoTipo: "lote", alvoId: lote.id, detalhes: { codigo: lote.codigo } });
    return paraTela(lote);
};

const EsquemaEdicao = z.object({
    descricao,
    status: z.enum(["aberto", "fechado"], { error: "Status inválido." }),
});

/** Edita descrição e status. Fechar zera o percentual (o que ele tinha precisa ir para os outros lotes). */
export const editarLote = async (ctx: Contexto, eu: UsuarioSessao, id: string, corpo: unknown) => {
    const d = validar(EsquemaEdicao, corpo);
    const antes = await ctx.db.selectFrom("lotes").selectAll().where("id", "=", id).executeTakeFirst();
    if (!antes) throw naoEncontrado("Lote não encontrado.");
    const mudancas = { descricao: d.descricao, status: d.status, percentual_bps: d.status === "fechado" ? 0 : antes.percentual_bps, atualizado_em: agoraIso() };
    await ctx.db.updateTable("lotes").set(mudancas).where("id", "=", id).execute();
    await auditar(ctx.db, { atorId: eu.id, acao: "lote.editado", alvoTipo: "lote", alvoId: id, detalhes: { status: d.status } });
    return paraTela({ ...antes, ...mudancas });
};

const EsquemaPercentuais = z.object({
    ciclo: cicloValido,
    itens: z
        .array(z.object({ id: z.string().min(1), percentualBps: z.number().int("Use números inteiros.").min(0).max(CEM_POR_CENTO) }), { error: "Informe os percentuais." })
        .min(1, "Informe os percentuais."),
});

/** Salva os percentuais dos lotes abertos de um ciclo, de uma vez: precisam somar 100%. */
export const salvarPercentuais = async (ctx: Contexto, eu: UsuarioSessao, corpo: unknown) => {
    const { ciclo, itens } = validar(EsquemaPercentuais, corpo);
    await ctx.db.transaction().execute(async (trx) => {
        const abertos = await trx.selectFrom("lotes").select("id").where("ciclo", "=", ciclo).where("status", "=", "aberto").execute();
        const ids = new Set(abertos.map((l) => l.id));
        if (itens.length !== ids.size || itens.some((i) => !ids.has(i.id))) throw erroValidacao({ itens: "Envie o percentual de todos os lotes abertos do ciclo." });
        const soma = itens.reduce((s, i) => s + i.percentualBps, 0);
        if (soma !== CEM_POR_CENTO) throw erroValidacao({ itens: `A soma precisa dar 100% (está em ${(soma / 100).toLocaleString("pt-BR")}%).` });
        const agora = agoraIso();
        for (const i of itens) await trx.updateTable("lotes").set({ percentual_bps: i.percentualBps, atualizado_em: agora }).where("id", "=", i.id).execute();
        await auditar(trx, { atorId: eu.id, acao: "lote.percentuais", alvoTipo: "ciclo", alvoId: ciclo, detalhes: { itens } });
    });
    return lotesDoAdmin(ctx, ciclo);
};
