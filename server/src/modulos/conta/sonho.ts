import { z } from "zod";
import type { Contexto, UsuarioSessao } from "../../contexto";
import type { Sonho } from "../../db/tipos";
import { agoraIso } from "../../shared/tempo";
import { validar } from "../../shared/validacao";

/** Quantas pessoas indicadas direto, com a conta ativa, enchem a barra de cada sonho (valores provisórios, 29/12/2026). */
export const META_DO_SONHO: Record<Sonho, number> = { moto: 10, carro: 20, patrimonio: 20, imovel: 50 };

const EsquemaSonho = z.object({ sonho: z.enum(["carro", "moto", "imovel", "patrimonio"], { error: "Escolha um dos sonhos." }) });

/** O sonho da pessoa e quanto falta para ele. O admin não tem link de indicação: fica sempre em zero. */
export const meuSonho = async (ctx: Contexto, eu: UsuarioSessao) => {
    const { sonho } = await ctx.db.selectFrom("usuarios").select("sonho").where("id", "=", eu.id).executeTakeFirstOrThrow();
    if (!sonho) return { sonho: null, indicados: 0, meta: 0, pct: 0 };
    const contas = eu.perfil === "admin" ? [] : await ctx.db.selectFrom("usuarios").select("id").where("indicador_id", "=", eu.id).where("perfil", "=", "usuario").where("status", "=", "ativo").execute();
    const meta = META_DO_SONHO[sonho];
    // para baixo: 100% só com a meta completa
    return { sonho, indicados: contas.length, meta, pct: Math.min(100, Math.floor((contas.length / meta) * 100)) };
};

export const escolherSonho = async (ctx: Contexto, eu: UsuarioSessao, corpo: unknown) => {
    const { sonho } = validar(EsquemaSonho, corpo);
    await ctx.db.updateTable("usuarios").set({ sonho, atualizado_em: agoraIso() }).where("id", "=", eu.id).execute();
    return meuSonho(ctx, eu);
};
