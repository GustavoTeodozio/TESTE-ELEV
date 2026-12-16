import type { AvisoPagamento, GatewayPagamento, MetodoPagamento, PedidoLink } from "./gateway";

/**
 * Cliente da API de checkout da InfinitePay (https://www.infinitepay.io/checkout-documentacao).
 * - Criar link: POST /links, com valores em centavos. A resposta traz só a URL; o slug é o fim dela.
 * - Conferir: POST /payment_check. O webhook não tem assinatura, então todo aviso é conferido aqui antes de valer.
 * - Webhook: { order_nsu, transaction_nsu, invoice_slug, receipt_url, ... }.
 * - Volta do checkout: /investimentos?pagamento=<aporte>&transaction_nsu=...&slug=...&receipt_url=...
 * Não existe ambiente de testes: todo link é real. Nos testes automáticos, o Contexto recebe um gateway falso.
 */

const BASE = "https://api.checkout.infinitepay.io";
const TEMPO_LIMITE_MS = 10_000;

/** Telefone no formato que o checkout aceita (+55DDDNÚMERO); sem um válido, o campo vai vazio. */
const telefoneE164 = (t: string | null) => {
    const d = (t ?? "").replace(/\D/g, "");
    if (d.length === 10 || d.length === 11) return `+55${d}`;
    if ((d.length === 12 || d.length === 13) && d.startsWith("55")) return `+${d}`;
    return undefined;
};

/** Cliente no formato do checkout (sem telefone válido, o campo vai vazio). */
const cliente = (c: NonNullable<PedidoLink["cliente"]>) => {
    const telefone = telefoneE164(c.telefone);
    return { name: c.nome, email: c.email, ...(telefone ? { phone_number: telefone } : {}) };
};

const metodoDe = (v: unknown): MetodoPagamento | null => (v === "pix" || v === "credit_card" ? v : null);
const inteiro = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v) : null);
/** Texto não vazio e de tamanho razoável; qualquer outra coisa vira null. */
const texto = (v: unknown, max: number) => (typeof v === "string" && v.length > 0 && v.length <= max ? v : null);

/** Só aceita comprovante da própria InfinitePay (o link é mostrado ao investidor e ao admin). */
const comprovanteSeguro = (url: unknown) => {
    const s = texto(url, 1000);
    if (!s) return null;
    try {
        const u = new URL(s);
        return u.protocol === "https:" && (u.hostname === "infinitepay.io" || u.hostname.endsWith(".infinitepay.io")) ? u.toString() : null;
    } catch {
        return null;
    }
};

const montarAviso = (pedido: unknown, transacao: unknown, slug: unknown, recibo: unknown): AvisoPagamento | null => {
    const pedidoId = texto(pedido, 100);
    const transacaoId = texto(transacao, 200);
    const referencia = texto(slug, 200);
    if (!pedidoId || !transacaoId || !referencia) return null;
    return { pedidoId, transacaoId, referencia, comprovanteUrl: comprovanteSeguro(recibo) };
};

/**
 * Peças que não dependem da chave (ler o webhook e a volta do checkout).
 * Separadas para os testes usarem a leitura de verdade com um gateway falso.
 */
export const leituraInfinitePay = {
    provedor: "infinitepay",
    lerWebhook(corpo: unknown) {
        const b = (corpo ?? {}) as Record<string, unknown>;
        return montarAviso(b.order_nsu, b.transaction_nsu, b.invoice_slug ?? b.slug, b.receipt_url);
    },
    lerRetorno(pedidoId: string, p: Record<string, string>) {
        return montarAviso(pedidoId, p.transaction_nsu, p.slug, p.receipt_url);
    },
} satisfies Pick<GatewayPagamento, "provedor" | "lerWebhook" | "lerRetorno">;

export const criarInfinitePay = (opcoes: { handle: string; chave: string; fetch?: typeof fetch }): GatewayPagamento => {
    const f = opcoes.fetch ?? fetch;
    const chamar = async (caminho: string, corpo: unknown) => {
        const r = await f(`${BASE}${caminho}`, {
            method: "POST",
            headers: { "Content-Type": "application/json", "X-Api-Key": opcoes.chave },
            body: JSON.stringify(corpo),
            signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
        });
        const resposta = await r.text();
        if (!r.ok) throw new Error(`InfinitePay ${caminho} respondeu ${r.status}: ${resposta.slice(0, 300)}`);
        return JSON.parse(resposta) as Record<string, unknown>;
    };
    return {
        ...leituraInfinitePay,
        async criarLink(p) {
            const r = await chamar("/links", {
                handle: opcoes.handle,
                items: [{ description: p.descricao, price: p.valorCentavos, quantity: 1 }],
                order_nsu: p.pedidoId,
                ...(p.cliente ? { customer: cliente(p.cliente) } : {}),
                redirect_url: p.retornoUrl,
                webhook_url: p.webhookUrl,
                options: { single_payment: true, require_delivery_address: false, valid_until: p.validoAte, payment_methods_enabled: ["pix", "credit_card"] },
            });
            const url = typeof r.url === "string" ? r.url : "";
            const slug = (url.split("?")[0] ?? "").split("/").filter(Boolean).pop() ?? "";
            if (!url.startsWith("https://") || !slug) throw new Error("InfinitePay /links não devolveu a URL do link.");
            return { url, referencia: slug };
        },
        async conferir(a) {
            const r = await chamar("/payment_check", { handle: opcoes.handle, order_nsu: a.pedidoId, transaction_nsu: a.transacaoId, slug: a.referencia });
            return { pago: r.paid === true, valorCentavos: inteiro(r.amount), valorPagoCentavos: inteiro(r.paid_amount), metodo: metodoDe(r.capture_method) };
        },
    };
};
