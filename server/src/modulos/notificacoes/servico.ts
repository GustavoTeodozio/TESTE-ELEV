import type { Kysely } from "kysely";
import type { Contexto, UsuarioSessao } from "../../contexto";
import type { BancoDeDados } from "../../db/tipos";
import { novoId } from "../../shared/ids";
import { agoraIso } from "../../shared/tempo";

/** Avisos do sino. Por enquanto só no app (sem e-mail nem WhatsApp). */

export type NovaNotificacao = { tipo: string; titulo: string; texto: string; link?: string | null };

/** Grava o aviso para cada conta (aceita a transação de quem chama). */
export const notificar = async (db: Kysely<BancoDeDados>, usuarioIds: string[], n: NovaNotificacao) => {
    if (!usuarioIds.length) return;
    const criado_em = agoraIso();
    await db
        .insertInto("notificacoes")
        .values(usuarioIds.map((usuario_id) => ({ id: novoId(), usuario_id, tipo: n.tipo, titulo: n.titulo, texto: n.texto, link: n.link ?? null, criado_em, lida_em: null })))
        .execute();
};

/** Todos os administradores ativos. */
export const idsDosAdmins = async (db: Kysely<BancoDeDados>) =>
    (await db.selectFrom("usuarios").select("id").where("perfil", "=", "admin").where("status", "=", "ativo").execute()).map((u) => u.id);

const LIMITE = 30;

export const listarNotificacoes = async (ctx: Contexto, eu: UsuarioSessao) => {
    const linhas = await ctx.db.selectFrom("notificacoes").selectAll().where("usuario_id", "=", eu.id).orderBy("criado_em", "desc").limit(LIMITE).execute();
    const naoLidas = await ctx.db
        .selectFrom("notificacoes")
        .select((eb) => eb.fn.countAll<number>().as("n"))
        .where("usuario_id", "=", eu.id)
        .where("lida_em", "is", null)
        .executeTakeFirstOrThrow();
    return {
        naoLidas: Number(naoLidas.n),
        itens: linhas.map((l) => ({ id: l.id, tipo: l.tipo, titulo: l.titulo, texto: l.texto, link: l.link, criadoEm: l.criado_em, lida: l.lida_em !== null })),
    };
};

export const marcarTodasLidas = async (ctx: Contexto, eu: UsuarioSessao) => {
    await ctx.db.updateTable("notificacoes").set({ lida_em: agoraIso() }).where("usuario_id", "=", eu.id).where("lida_em", "is", null).execute();
    return listarNotificacoes(ctx, eu);
};
