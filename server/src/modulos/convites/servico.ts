import type { Kysely } from "kysely";
import type { Contexto, UsuarioSessao } from "../../contexto";
import type { BancoDeDados, TipoConvite } from "../../db/tipos";
import { auditar } from "../../shared/auditoria";
import { naoEncontrado } from "../../shared/erros";
import { codigoAleatorio, novoId } from "../../shared/ids";
import { agoraIso } from "../../shared/tempo";

const TIPOS: TipoConvite[] = ["consultor", "investidor"];
const daquiDias = (dias: number) => new Date(Date.now() + dias * 86_400_000).toISOString();

type Vigente = { codigo: string; expiraEm: string };

/**
 * Garante os dois links do consultor ("convidar consultor" e "indicar investidor"), sempre válidos.
 * Link vencido ou revogado ganha um código novo (o antigo deixa de existir). Idempotente.
 */
export const garantirConvites = async (db: Kysely<BancoDeDados>, consultorId: string, validadeDias = 30): Promise<Record<TipoConvite, Vigente>> => {
    const agora = agoraIso();
    const existentes = await db.selectFrom("convites").select(["id", "tipo", "codigo", "ativo", "expira_em"]).where("consultor_id", "=", consultorId).execute();
    const r = {} as Record<TipoConvite, Vigente>;
    for (const tipo of TIPOS) {
        const atual = existentes.find((c) => c.tipo === tipo);
        if (atual && atual.ativo === 1 && atual.expira_em && atual.expira_em > agora) {
            r[tipo] = { codigo: atual.codigo, expiraEm: atual.expira_em };
            continue;
        }
        const novo = { codigo: codigoAleatorio(10), expiraEm: daquiDias(validadeDias) };
        if (atual) {
            await db.updateTable("convites").set({ codigo: novo.codigo, ativo: 1, expira_em: novo.expiraEm, renovado_em: agora }).where("id", "=", atual.id).execute();
        } else {
            await db
                .insertInto("convites")
                .values({ id: novoId(), codigo: novo.codigo, consultor_id: consultorId, tipo, ativo: 1, criado_em: agora, expira_em: novo.expiraEm, renovado_em: null })
                .execute();
        }
        r[tipo] = novo;
    }
    return r;
};

const montarLinks = (ctx: Contexto, v: Record<TipoConvite, Vigente>) => {
    const base = ctx.config.APP_URL.replace(/\/$/, "");
    return {
        /** Link único: quem abre escolhe "Quero investir" ou "Quero ser consultor"; o vínculo com o consultor é automático. */
        link: `${base}/convite/${v.investidor.codigo}`,
        validadeLink: v.investidor.expiraEm,
        // links por público (anteriores ao link único): continuam válidos até vencer, também com a escolha
        convidarConsultor: `${base}/convite/${v.consultor.codigo}`,
        indicarInvestidor: `${base}/convite/${v.investidor.codigo}`,
        validade: { consultor: v.consultor.expiraEm, investidor: v.investidor.expiraEm },
    };
};

export const linksDoConsultor = async (ctx: Contexto, consultorId: string) => montarLinks(ctx, await garantirConvites(ctx.db, consultorId, ctx.config.CONVITE_DIAS));

/**
 * O consultor troca um link (ex.: compartilhou no lugar errado): o código antigo para de funcionar na hora.
 * "unico" troca todos os links dele de uma vez (o único e os antigos por público).
 */
export const renovarConvite = async (ctx: Contexto, consultor: UsuarioSessao, tipo: TipoConvite | "unico") => {
    await ctx.db.transaction().execute(async (trx) => {
        let q = trx.updateTable("convites").set({ ativo: 0 }).where("consultor_id", "=", consultor.id);
        if (tipo !== "unico") q = q.where("tipo", "=", tipo);
        await q.execute();
        await garantirConvites(trx, consultor.id, ctx.config.CONVITE_DIAS);
        await auditar(trx, { atorId: consultor.id, acao: "convite.renovado", alvoTipo: "usuario", alvoId: consultor.id, detalhes: { tipo } });
    });
    return linksDoConsultor(ctx, consultor.id);
};

/** O administrador invalida os links atuais de um consultor (vazamento, uso indevido). Novos links só quando o consultor abrir a equipe. */
export const revogarConvites = async (ctx: Contexto, ator: UsuarioSessao, consultorId: string) => {
    const r = await ctx.db.updateTable("convites").set({ ativo: 0 }).where("consultor_id", "=", consultorId).where("ativo", "=", 1).executeTakeFirst();
    if (!Number(r.numUpdatedRows)) throw naoEncontrado("Esta conta não tem links de convite ativos.");
    await auditar(ctx.db, { atorId: ator.id, acao: "convite.revogado", alvoTipo: "usuario", alvoId: consultorId });
    return { revogados: Number(r.numUpdatedRows) };
};

/**
 * Convite válido: de um consultor ou o link geral da ELEV. `indicador_id` é quem fica como indicador de quem se cadastrar:
 * o consultor dono do link, ou o administrador que criou o link geral (nulo só se esse admin não estiver mais ativo).
 */
export type ConviteValido =
    | { origem: "consultor"; id: string; tipo: TipoConvite; consultor_id: string; consultor_nome: string; indicador_id: string }
    | { origem: "geral"; id: string; tipo: TipoConvite; consultor_id: null; consultor_nome: null; indicador_id: string | null };

const CONVITE_INVALIDO = "Este link de convite não é válido ou expirou. Peça um link novo a quem te convidou.";

/**
 * Valida o convite no servidor: código existente, ativo e dentro da validade (de consultor ativo, ou o link geral).
 * Mesma resposta para "não existe", "revogado" e "vencido" (não revela quais códigos existiram).
 */
export const validarConvite = async (db: Kysely<BancoDeDados>, codigo: string): Promise<ConviteValido> => {
    const agora = agoraIso();
    const convite = await db
        .selectFrom("convites as c")
        .innerJoin("usuarios as u", "u.id", "c.consultor_id")
        .select(["c.id", "c.tipo", "c.consultor_id", "u.nome as consultor_nome"])
        .where("c.codigo", "=", codigo)
        .where("c.ativo", "=", 1)
        .where("c.expira_em", ">", agora)
        .where("u.perfil", "=", "consultor")
        .where("u.status", "=", "ativo")
        .executeTakeFirst();
    if (convite) return { origem: "consultor", ...convite, indicador_id: convite.consultor_id };

    const geral = await db
        .selectFrom("convites_gerais as g")
        .leftJoin("usuarios as a", (j) => j.onRef("a.id", "=", "g.criado_por").on("a.perfil", "=", "admin").on("a.status", "=", "ativo"))
        .select(["g.id", "g.tipo", "a.id as admin_id"])
        .where("g.codigo", "=", codigo)
        .where("g.ativo", "=", 1)
        .where("g.expira_em", ">", agora)
        .executeTakeFirst();
    if (geral) return { origem: "geral", id: geral.id, tipo: geral.tipo, consultor_id: null, consultor_nome: null, indicador_id: geral.admin_id };
    throw naoEncontrado(CONVITE_INVALIDO);
};

/* ---------- link geral da ELEV (administrador) ---------- */

/**
 * Um link geral vigente por público (consultor e investidor), para divulgar em grupos separados.
 * Vencido ou revogado ganha código novo (o antigo deixa de existir). Códigos com 12 caracteres, os de consultor com 10.
 */
const garantirLinkGeral = async (ctx: Contexto, atorId: string, tipo: TipoConvite, forcarNovo = false) => {
    const agora = agoraIso();
    const atual = await ctx.db.selectFrom("convites_gerais").selectAll().where("tipo", "=", tipo).executeTakeFirst();
    if (atual && !forcarNovo && atual.ativo === 1 && atual.expira_em > agora) return atual;
    const novo = { codigo: codigoAleatorio(12), expira_em: daquiDias(ctx.config.CONVITE_GERAL_DIAS) };
    if (atual) {
        await ctx.db.updateTable("convites_gerais").set({ ...novo, ativo: 1, renovado_em: agora }).where("id", "=", atual.id).execute();
        return { ...atual, ...novo, ativo: 1, renovado_em: agora };
    }
    const linha = { id: novoId(), tipo, ...novo, ativo: 1, criado_em: agora, renovado_em: null, criado_por: atorId };
    await ctx.db.insertInto("convites_gerais").values(linha).execute();
    return linha;
};

const montarLinkGeral = (ctx: Contexto, l: { codigo: string; expira_em: string }) => ({
    link: `${ctx.config.APP_URL.replace(/\/$/, "")}/convite/${l.codigo}`,
    validade: l.expira_em,
});

/**
 * Links gerais da ELEV. `unico` é o link a divulgar: quem abre escolhe "Quero investir" ou "Quero ser consultor".
 * `consultor` e `investidor` são os links por público anteriores, que continuam válidos até vencer.
 */
export const linksGerais = async (ctx: Contexto, ator: UsuarioSessao) => {
    const investidor = montarLinkGeral(ctx, await garantirLinkGeral(ctx, ator.id, "investidor"));
    return { unico: investidor, consultor: montarLinkGeral(ctx, await garantirLinkGeral(ctx, ator.id, "consultor")), investidor };
};

/**
 * Troca um link geral (ex.: foi parar onde não devia): o anterior para de funcionar na hora; o outro tipo não muda.
 * "unico" troca os dois de uma vez (o link único e o antigo de consultores).
 */
export const renovarLinkGeral = async (ctx: Contexto, ator: UsuarioSessao, tipo: string) => {
    if (tipo !== "consultor" && tipo !== "investidor" && tipo !== "unico") throw naoEncontrado("Tipo de link inválido.");
    const tipos: TipoConvite[] = tipo === "unico" ? ["investidor", "consultor"] : [tipo];
    let primeiro: Awaited<ReturnType<typeof garantirLinkGeral>> | null = null;
    for (const t of tipos) {
        const l = await garantirLinkGeral(ctx, ator.id, t, true);
        primeiro ??= l;
        await auditar(ctx.db, { atorId: ator.id, acao: "convite_geral.renovado", alvoTipo: "convite_geral", alvoId: l.id, detalhes: { tipo: t } });
    }
    return montarLinkGeral(ctx, primeiro!);
};
