import { z } from "zod";
import type { Contexto, UsuarioSessao } from "../../contexto";
import { agoraIso } from "../../shared/tempo";
import { validar } from "../../shared/validacao";

/** Valor do sonho: o teto cabe no inteiro do Postgres (em centavos). */
const MINIMO_CENTAVOS = 1_000_00;
const MAXIMO_CENTAVOS = 20_000_000_00;

export const EsquemaSonho = z.object({
    sonho: z.enum(["carro", "moto", "imovel", "patrimonio"], { error: "Escolha um dos sonhos." }),
    valorCentavos: z
        .number({ error: "Informe o valor do seu sonho." })
        .int("Valor inválido.")
        .min(MINIMO_CENTAVOS, "O valor mínimo é de R$ 1.000,00.")
        .max(MAXIMO_CENTAVOS, "O valor máximo é de R$ 20 milhões."),
});

/** O sonho da pessoa e quanto do valor dele ela já aportou (só aportes com pagamento confirmado, como em "Capital investido"). */
export const meuSonho = async (ctx: Contexto, eu: UsuarioSessao) => {
    const u = await ctx.db.selectFrom("usuarios").select(["sonho", "sonho_valor_centavos"]).where("id", "=", eu.id).executeTakeFirstOrThrow();
    const aportes = await ctx.db.selectFrom("aportes_simulados").select("principal_centavos").where("investidor_id", "=", eu.id).where("status", "=", "ativo").execute();
    const aportadoCentavos = aportes.reduce((s, a) => s + a.principal_centavos, 0);
    const valorCentavos = u.sonho_valor_centavos;
    // uma casa decimal, para baixo: 100% só com o valor completo
    const pct = valorCentavos ? Math.min(100, Math.floor((aportadoCentavos * 1000) / valorCentavos) / 10) : 0;
    return { sonho: u.sonho, valorCentavos, aportadoCentavos, pct };
};

export const escolherSonho = async (ctx: Contexto, eu: UsuarioSessao, corpo: unknown) => {
    const { sonho, valorCentavos } = validar(EsquemaSonho, corpo);
    await ctx.db.updateTable("usuarios").set({ sonho, sonho_valor_centavos: valorCentavos, atualizado_em: agoraIso() }).where("id", "=", eu.id).execute();
    return meuSonho(ctx, eu);
};
