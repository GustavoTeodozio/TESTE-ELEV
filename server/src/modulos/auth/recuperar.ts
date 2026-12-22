import { z } from "zod";
import type { Contexto } from "../../contexto";
import { auditar } from "../../shared/auditoria";
import { consumirLimite, HORA } from "../../shared/limites";
import { validar } from "../../shared/validacao";
import { gerarLinkSenha } from "../contas/servico";
import { mensagemDeRecuperacao } from "../email/mensagens";

const EsquemaRecuperar = z.object({ email: z.string().trim().toLowerCase().email("Informe um e-mail válido.").max(200) });
const MUITOS_PEDIDOS = "Muitos pedidos de recuperação. Aguarde um pouco e tente de novo.";

/** Validade do link de recuperação: mais curta que a do link que o admin gera (72 h). */
export const HORAS_LINK_RECUPERACAO = 1;

/**
 * "Esqueci minha senha": manda o link de criar senha nova para o e-mail, se ele for de uma conta ativa.
 * A resposta é sempre a mesma (e chega antes do envio), para a tela não servir para descobrir quem tem conta.
 * Limites por IP e por e-mail seguram abuso e caixa de entrada lotada.
 */
export const pedirRecuperacao = async (ctx: Contexto, corpo: unknown, ip: string) => {
    const { email } = validar(EsquemaRecuperar, corpo ?? {});
    await consumirLimite(ctx.db, `recuperar-ip:${ip}`, ctx.config.LIMITE_RECUPERAR_IP_HORA, HORA, MUITOS_PEDIDOS);
    await consumirLimite(ctx.db, `recuperar-email:${email}`, ctx.config.LIMITE_RECUPERAR_EMAIL_HORA, HORA, MUITOS_PEDIDOS);

    const correio = ctx.correio;
    if (correio) {
        void (async () => {
            const conta = await ctx.db.selectFrom("usuarios").select(["id", "nome", "email"]).where("email", "=", email).where("status", "=", "ativo").executeTakeFirst();
            if (!conta) return;
            const link = await gerarLinkSenha(ctx, conta.id, HORAS_LINK_RECUPERACAO);
            try {
                await correio.enviar(mensagemDeRecuperacao({ nome: conta.nome, email: conta.email, link }));
                await auditar(ctx.db, { atorId: null, acao: "senha.recuperacao_enviada", alvoTipo: "usuario", alvoId: conta.id, detalhes: { ip } });
            } catch (e) {
                await auditar(ctx.db, { atorId: null, acao: "senha.recuperacao_falhou", alvoTipo: "usuario", alvoId: conta.id, detalhes: { ip, erro: String((e as Error)?.message ?? e).slice(0, 200) } });
            }
        })().catch((e) => console.error("Recuperação de senha:", e));
    }
    return { ok: true };
};
