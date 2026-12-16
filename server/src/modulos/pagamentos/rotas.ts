import type { FastifyInstance } from "fastify";
import type { Contexto } from "../../contexto";
import { exigir, usuarioDe } from "../auth/guardas";
import { conferirAviso, conferirRetorno, linkDePagamento } from "./servico";

export const rotasPagamentos = (app: FastifyInstance, ctx: Contexto) => {
    // o admin também paga o próprio aporte; o serviço confere que o aporte é de quem pede
    const investidor = { preHandler: exigir("usuario", "admin") };
    // abre (ou reaproveita) o link de pagamento do aporte da própria pessoa
    app.post<{ Params: { id: string } }>("/api/aportes/:id/pagamento", investidor, async (req) => linkDePagamento(ctx, usuarioDe(req), req.params.id));
    // a pessoa voltou do checkout: confere na hora com os dados que a InfinitePay pôs no endereço de retorno
    app.post<{ Params: { id: string } }>("/api/aportes/:id/pagamento/conferir", investidor, async (req) => conferirRetorno(ctx, usuarioDe(req), req.params.id, req.body));

    /**
     * Webhook da InfinitePay (público, sem sessão). Responde 200 na hora, como a InfinitePay pede (menos de 1 s),
     * e confere o pagamento depois. Se a conferência falhar, o pagamento ainda é conferido quando a pessoa volta
     * do checkout, e o admin pode confirmar à mão.
     */
    app.post("/api/pagamentos/infinitepay/webhook", async (req, res) => {
        const b = (req.body ?? {}) as Record<string, unknown>;
        const aviso = { order_nsu: b.order_nsu, transaction_nsu: b.transaction_nsu, slug: b.invoice_slug ?? b.slug, receipt_url: b.receipt_url };
        if (ctx.pagamentos) {
            const tarefa = conferirAviso(ctx, aviso)
                .then((r) => req.log.info({ resultado: r, pedido: aviso.order_nsu }, "webhook InfinitePay"))
                .catch((e: unknown) => req.log.error(e, "webhook InfinitePay: falha ao conferir"));
            webhooksEmAndamento.add(tarefa);
            void tarefa.finally(() => webhooksEmAndamento.delete(tarefa));
        }
        return res.status(200).send({ ok: true });
    });
};

/** Conferências do webhook ainda rodando (os testes esperam por elas). */
export const webhooksEmAndamento = new Set<Promise<unknown>>();
