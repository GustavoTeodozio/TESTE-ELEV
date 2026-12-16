/**
 * Cliente da API de checkout da InfinitePay (https://www.infinitepay.io/checkout-documentacao).
 * - Criar link: POST /links, com valores em centavos. A resposta traz só a URL; o slug é o fim dela.
 * - Conferir: POST /payment_check. O webhook não tem assinatura, então todo aviso é conferido aqui antes de valer.
 * Não existe ambiente de testes: todo link é real. Nos testes automáticos, o Contexto recebe um gateway falso.
 */

export type MetodoPagamento = "pix" | "credit_card";

export type PedidoLink = {
    pedidoId: string; // order_nsu: o id do aporte
    descricao: string;
    valorCentavos: number;
    cliente: { nome: string; email: string; telefone: string | null };
    retornoUrl: string;
    webhookUrl: string;
    validoAte: string; // ISO
};

export type Conferencia = {
    pago: boolean;
    valorCentavos: number | null; // amount: o valor cobrado (o do aporte)
    valorPagoCentavos: number | null; // paid_amount: maior que amount quando o cartão foi parcelado com juros
    metodo: MetodoPagamento | null;
};

export interface GatewayPagamento {
    criarLink(p: PedidoLink): Promise<{ url: string; slug: string }>;
    conferir(c: { pedidoId: string; transacaoNsu: string; slug: string }): Promise<Conferencia>;
}

const BASE = "https://api.checkout.infinitepay.io";
const TEMPO_LIMITE_MS = 10_000;

/** Telefone no formato que o checkout aceita (+55DDDNÚMERO); sem um válido, o campo vai vazio. */
const telefoneE164 = (t: string | null) => {
    const d = (t ?? "").replace(/\D/g, "");
    if (d.length === 10 || d.length === 11) return `+55${d}`;
    if ((d.length === 12 || d.length === 13) && d.startsWith("55")) return `+${d}`;
    return undefined;
};

const metodoDe = (v: unknown): MetodoPagamento | null => (v === "pix" || v === "credit_card" ? v : null);
const inteiro = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v) : null);

export const criarInfinitePay = (opcoes: { handle: string; chave: string; fetch?: typeof fetch }): GatewayPagamento => {
    const f = opcoes.fetch ?? fetch;
    const chamar = async (caminho: string, corpo: unknown) => {
        const r = await f(`${BASE}${caminho}`, {
            method: "POST",
            headers: { "Content-Type": "application/json", "X-Api-Key": opcoes.chave },
            body: JSON.stringify(corpo),
            signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
        });
        const texto = await r.text();
        if (!r.ok) throw new Error(`InfinitePay ${caminho} respondeu ${r.status}: ${texto.slice(0, 300)}`);
        return JSON.parse(texto) as Record<string, unknown>;
    };
    return {
        async criarLink(p) {
            const telefone = telefoneE164(p.cliente.telefone);
            const r = await chamar("/links", {
                handle: opcoes.handle,
                items: [{ description: p.descricao, price: p.valorCentavos, quantity: 1 }],
                order_nsu: p.pedidoId,
                customer: { name: p.cliente.nome, email: p.cliente.email, ...(telefone ? { phone_number: telefone } : {}) },
                redirect_url: p.retornoUrl,
                webhook_url: p.webhookUrl,
                options: { single_payment: true, require_delivery_address: false, valid_until: p.validoAte, payment_methods_enabled: ["pix", "credit_card"] },
            });
            const url = typeof r.url === "string" ? r.url : "";
            const slug = (url.split("?")[0] ?? "").split("/").filter(Boolean).pop() ?? "";
            if (!url.startsWith("https://") || !slug) throw new Error("InfinitePay /links não devolveu a URL do link.");
            return { url, slug };
        },
        async conferir(c) {
            const r = await chamar("/payment_check", { handle: opcoes.handle, order_nsu: c.pedidoId, transaction_nsu: c.transacaoNsu, slug: c.slug });
            return { pago: r.paid === true, valorCentavos: inteiro(r.amount), valorPagoCentavos: inteiro(r.paid_amount), metodo: metodoDe(r.capture_method) };
        },
    };
};
