import type { Kysely } from "kysely";
import type { Contexto, UsuarioSessao } from "../../contexto";
import type { BancoDeDados, TipoConvite } from "../../db/tipos";
import { auditar } from "../../shared/auditoria";
import { naoEncontrado } from "../../shared/erros";
import { codigoAleatorio, novoId } from "../../shared/ids";
import { agoraIso } from "../../shared/tempo";

const daquiDias = (dias: number) => new Date(Date.now() + dias * 86_400_000).toISOString();

type Vigente = { codigo: string; expiraEm: string };

/**
 * Perfil único: cada conta tem um link de indicação só (guardado com o tipo "investidor"), sempre válido.
 * Os links antigos de "convidar consultor" continuam aceitos até vencer, mas não são mais renovados.
 * Link vencido ou revogado ganha um código novo (o antigo deixa de existir). Idempotente.
 */
export const garantirConvites = async (db: Kysely<BancoDeDados>, contaId: string, validadeDias = 30): Promise<Vigente> => {
    const agora = agoraIso();
    const atual = await db.selectFrom("convites").select(["id", "codigo", "ativo", "expira_em"]).where("consultor_id", "=", contaId).where("tipo", "=", "investidor").executeTakeFirst();
    if (atual && atual.ativo === 1 && atual.expira_em && atual.expira_em > agora) return { codigo: atual.codigo, expiraEm: atual.expira_em };
    const novo = { codigo: codigoAleatorio(10), expiraEm: daquiDias(validadeDias) };
    if (atual) {
        await db.updateTable("convites").set({ codigo: novo.codigo, ativo: 1, expira_em: novo.expiraEm, renovado_em: agora }).where("id", "=", atual.id).execute();
    } else {
        await db
            .insertInto("convites")
            .values({ id: novoId(), codigo: novo.codigo, consultor_id: contaId, tipo: "investidor", ativo: 1, criado_em: agora, expira_em: novo.expiraEm, renovado_em: null })
            .execute();
    }
    return novo;
};

/** O link de indicação da conta: quem abre se cadastra já ligado a ela. */
export const linksDoConsultor = async (ctx: Contexto, contaId: string) => {
    const v = await garantirConvites(ctx.db, contaId, ctx.config.CONVITE_DIAS);
    return { link: `${ctx.config.APP_URL.replace(/\/$/, "")}/convite/${v.codigo}`, validadeLink: v.expiraEm };
};

/** A pessoa troca o link (ex.: compartilhou no lugar errado): todos os códigos dela param de funcionar na hora. */
export const renovarConvite = async (ctx: Contexto, conta: UsuarioSessao) => {
    await ctx.db.transaction().execute(async (trx) => {
        await trx.updateTable("convites").set({ ativo: 0 }).where("consultor_id", "=", conta.id).execute();
        await garantirConvites(trx, conta.id, ctx.config.CONVITE_DIAS);
        await auditar(trx, { atorId: conta.id, acao: "convite.renovado", alvoTipo: "usuario", alvoId: conta.id });
    });
    return linksDoConsultor(ctx, conta.id);
};

/** O administrador invalida os links atuais de um consultor (vazamento, uso indevido). Novos links só quando o consultor abrir a equipe. */
export const revogarConvites = async (ctx: Contexto, ator: UsuarioSessao, consultorId: string) => {
    const r = await ctx.db.updateTable("convites").set({ ativo: 0 }).where("consultor_id", "=", consultorId).where("ativo", "=", 1).executeTakeFirst();
    if (!Number(r.numUpdatedRows)) throw naoEncontrado("Esta conta não tem links de convite ativos.");
    await auditar(ctx.db, { atorId: ator.id, acao: "convite.revogado", alvoTipo: "usuario", alvoId: consultorId });
    return { revogados: Number(r.numUpdatedRows) };
};

/**
 * Convite válido: de uma conta (link de indicação) ou o link geral da ELEV. `indicador_id` é quem fica como indicador de quem se cadastrar:
 * a conta dona do link, ou o administrador que criou o link geral (nulo só se esse admin não estiver mais ativo).
 */
export type ConviteValido =
    | { origem: "consultor"; id: string; tipo: TipoConvite; consultor_id: string; consultor_nome: string; indicador_id: string }
    | { origem: "geral"; id: string; tipo: TipoConvite; consultor_id: null; consultor_nome: null; indicador_id: string | null };

const CONVITE_INVALIDO = "Este link de convite não é válido ou expirou. Peça um link novo a quem te convidou.";

/**
 * Valida o convite no servidor: código existente, ativo e dentro da validade (de uma conta ativa, ou o link geral).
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
        .where("u.perfil", "=", "usuario")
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
 * Link geral vigente do tipo pedido. Vencido ou revogado ganha código novo (o antigo deixa de existir).
 * Códigos com 12 caracteres; os das contas, com 10.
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
 * Link geral da ELEV a divulgar (guardado com o tipo "investidor"). O antigo de consultores continua aceito até vencer.
 */
export const linksGerais = async (ctx: Contexto, ator: UsuarioSessao) => ({ unico: montarLinkGeral(ctx, await garantirLinkGeral(ctx, ator.id, "investidor")) });

/** Troca o link geral (ex.: foi parar onde não devia): o anterior e o antigo de consultores param de funcionar na hora. */
export const renovarLinkGeral = async (ctx: Contexto, ator: UsuarioSessao) => {
    await ctx.db.updateTable("convites_gerais").set({ ativo: 0 }).where("tipo", "=", "consultor").execute();
    const l = await garantirLinkGeral(ctx, ator.id, "investidor", true);
    await auditar(ctx.db, { atorId: ator.id, acao: "convite_geral.renovado", alvoTipo: "convite_geral", alvoId: l.id });
    return montarLinkGeral(ctx, l);
};
