import type { FastifyInstance } from "fastify";
import type { Contexto } from "../../contexto";
import { exigir, usuarioDe } from "../auth/guardas";
import { conferirRetorno, conferirWebhook, linkDePagamento } from "./servico";

export const rotasPagamentos = (app: FastifyInstance, ctx: Contexto) => {
    // o admin também paga o próprio aporte; o serviço confere que o aporte é de quem pede
    const investidor = { preHandler: exigir("usuario", "admin") };
    // abre (ou reaproveita) o link de pagamento do aporte da própria pessoa
    app.post<{ Params: { id: string } }>("/api/aportes/:id/pagamento", investidor, async (req) => linkDePagamento(ctx, usuarioDe(req), req.params.id));
    // a pessoa voltou do checkout: confere na hora com os parâmetros que a empresa pôs no endereço de volta
    app.post<{ Params: { id: string } }>("/api/aportes/:id/pagamento/conferir", investidor, async (req) => conferirRetorno(ctx, usuarioDe(req), req.params.id, req.body));

    /**
     * Webhook da empresa de pagamento (público, sem sessão), em /api/pagamentos/<empresa>/webhook.
     * Responde 200 na hora (as empresas pedem resposta rápida) e confere o pagamento depois. Se a conferência
     * falhar, o pagamento ainda é conferido quando a pessoa volta do checkout, e o admin pode confirmar à mão.
     * Aviso para uma empresa que não é a ligada agora é ignorado.
     */
    app.post<{ Params: { provedor: string } }>("/api/pagamentos/:provedor/webhook", async (req, res) => {
        const provedor = req.params.provedor;
        if (ctx.pagamentos && ctx.pagamentos.provedor === provedor) {
            const tarefa = conferirWebhook(ctx, req.body)
                .then((r) => req.log.info({ resultado: r, provedor }, "webhook de pagamento"))
                .catch((e: unknown) => req.log.error(e, `webhook de pagamento (${provedor}): falha ao conferir`));
            webhooksEmAndamento.add(tarefa);
            void tarefa.finally(() => webhooksEmAndamento.delete(tarefa));
        }
        return res.status(200).send({ ok: true });
    });
};

/** Conferências do webhook ainda rodando (os testes esperam por elas). */
export const webhooksEmAndamento = new Set<Promise<unknown>>();
