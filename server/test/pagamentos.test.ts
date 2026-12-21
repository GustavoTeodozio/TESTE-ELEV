import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AvisoPagamento, Conferencia, GatewayPagamento, PedidoLink } from "../src/modulos/pagamentos/gateway";
import { criarInfinitePay, leituraInfinitePay } from "../src/modulos/pagamentos/infinitepay";
import { webhooksEmAndamento } from "../src/modulos/pagamentos/rotas";
import { type ClienteApi, dadosPessoais, documentoTeste, gerarCpf, tokenDoLink } from "../src/scripts/cliente-inject";
import { ADMIN, criarAppTeste } from "./apoio";

const SENHA = "senha-teste-123";

/**
 * InfinitePay de mentira: guarda os links criados e responde a conferência como o teste mandar.
 * A leitura do webhook e da volta do checkout é a de verdade.
 */
const criarGatewayFalso = () => {
    const links: PedidoLink[] = [];
    const conferencias: AvisoPagamento[] = [];
    let resposta: Conferencia = { pago: true, valorCentavos: null, valorPagoCentavos: null, metodo: "pix" };
    const gateway: GatewayPagamento = {
        ...leituraInfinitePay,
        async criarLink(p) {
            links.push(p);
            const slug = `slug${links.length}`;
            return { url: `https://checkout.infinitepay.io/elevinvest/${slug}`, referencia: slug };
        },
        async conferir(c) {
            conferencias.push(c);
            // como a de verdade: fatura que ela não emitiu nunca vem paga
            return c.referencia === "inventado" ? { ...resposta, pago: false } : resposta;
        },
    };
    return { gateway, links, conferencias, responder: (r: Partial<Conferencia>) => (resposta = { ...resposta, ...r }) };
};

const esperarWebhooks = () => Promise.all([...webhooksEmAndamento]);

let t: Awaited<ReturnType<typeof criarAppTeste>>;
let adm: ClienteApi;
let inv: ClienteApi;
let outro: ClienteApi;
let falso: ReturnType<typeof criarGatewayFalso>;

const criarConta = async (nome: string, base9: string, email: string) => {
    const c = await adm.formulario("/api/admin/contas", { ...dadosPessoais(nome, gerarCpf(base9), email), perfil: "usuario", consentimentoDeclarado: "true" }, documentoTeste());
    expect(c.status, JSON.stringify(c.corpo)).toBe(201);
    await t.anon.post("/api/auth/senha", { token: tokenDoLink(c.corpo.linkDefinirSenha), senha: SENHA });
    return t.anon.entrar(email, SENHA);
};

beforeAll(async () => {
    falso = criarGatewayFalso();
    t = await criarAppTeste({ extras: { pagamentos: falso.gateway } });
    adm = await t.anon.entrar(ADMIN.email, ADMIN.senha);
    inv = await criarConta("Paula Pagadora", "555666777", "paula@teste.local");
    outro = await criarConta("Otto Outro", "666777888", "otto@teste.local");
});
afterAll(() => t.fechar());

const novoAporte = async (c: ClienteApi, valorCentavos = 2_000_00) => {
    const r = await c.post("/api/aportes", { valorCentavos });
    expect(r.status, JSON.stringify(r.corpo)).toBe(201);
    return r.corpo.id as string;
};

describe("Pagamento do aporte pela InfinitePay", () => {
    it("a lista de aportes diz que o pagamento online está ligado", async () => {
        expect((await inv.get("/api/aportes")).corpo.pagamentoOnline).toBe(true);
    });

    it("o link sai com o valor em centavos, o aporte como pedido, os dados da pessoa e o retorno para a ELEV; o mesmo link é reaproveitado", async () => {
        const id = await novoAporte(inv);
        const r = await inv.post(`/api/aportes/${id}/pagamento`);
        expect(r.status, JSON.stringify(r.corpo)).toBe(200);
        expect(r.corpo.url).toBe("https://checkout.infinitepay.io/elevinvest/slug1");
        const pedido = falso.links.at(-1)!;
        expect(pedido).toMatchObject({ pedidoId: id, valorCentavos: 2_000_00, descricao: "Aporte ELEV — 12 meses" });
        // nome, e-mail e telefone não vão: quem paga preenche no checkout
        expect(pedido.cliente).toBeUndefined();
        expect(pedido.retornoUrl).toBe(`http://app.teste/investimentos?pagamento=${id}`);
        expect(pedido.webhookUrl).toBe("http://app.teste/api/pagamentos/infinitepay/webhook");

        const de_novo = await inv.post(`/api/aportes/${id}/pagamento`);
        expect(de_novo.corpo.url).toBe(r.corpo.url);
        expect(falso.links).toHaveLength(1);
    });

    it("só a dona do aporte abre o pagamento; o admin e outra conta não", async () => {
        const id = await novoAporte(inv);
        expect((await outro.post(`/api/aportes/${id}/pagamento`)).status).toBe(404);
        // o admin paga só o próprio aporte, não o de um investidor
        expect((await adm.post(`/api/aportes/${id}/pagamento`)).status).toBe(404);
    });

    it("webhook falso (link que não é nosso) e pagamento não confirmado pela InfinitePay não ativam o aporte", async () => {
        const id = await novoAporte(inv);
        await inv.post(`/api/aportes/${id}/pagamento`);
        const slug = falso.links.length ? `slug${falso.links.length}` : "";

        expect((await t.anon.post("/api/pagamentos/infinitepay/webhook", { order_nsu: id, transaction_nsu: "x", invoice_slug: "inventado" })).status).toBe(200);
        falso.responder({ pago: false });
        await t.anon.post("/api/pagamentos/infinitepay/webhook", { order_nsu: id, transaction_nsu: "t1", invoice_slug: slug });
        await esperarWebhooks();
        falso.responder({ pago: true });
        expect((await inv.get(`/api/aportes/${id}`)).corpo.status).toBe("aguardando_pagamento");
    });

    it("pagamento real: o aviso traz o código da FATURA (diferente do fim do link) e mesmo assim ativa o aporte", async () => {
        const id = await novoAporte(inv, 1_000_00);
        await inv.post(`/api/aportes/${id}/pagamento`);
        const doLink = `slug${falso.links.length}`;
        falso.responder({ pago: true, valorCentavos: 1_000_00, valorPagoCentavos: 1_000_00, metodo: "pix" });
        const aviso = { order_nsu: id, transaction_nsu: "t-fatura", invoice_slug: "fatura-xyz", receipt_url: "https://recibo.infinitepay.io/fatura-xyz", capture_method: "pix", amount: 1_000_00, paid_amount: 1_000_00 };
        expect(aviso.invoice_slug).not.toBe(doLink);
        await t.anon.post("/api/pagamentos/infinitepay/webhook", aviso);
        await esperarWebhooks();
        // a conferência vai para a InfinitePay com o código da fatura, como a documentação pede
        expect(falso.conferencias.at(-1)).toMatchObject({ pedidoId: id, transacaoId: "t-fatura", referencia: "fatura-xyz" });
        const visto = (await inv.get(`/api/aportes/${id}`)).corpo;
        expect(visto.status).toBe("ativo");
        expect(visto.pagamento).toMatchObject({ metodo: "pix", comprovanteUrl: "https://recibo.infinitepay.io/fatura-xyz" });
    });

    it("a volta do checkout com o código da fatura também ativa o aporte", async () => {
        const id = await novoAporte(inv, 1_000_00);
        await inv.post(`/api/aportes/${id}/pagamento`);
        const r = await inv.post(`/api/aportes/${id}/pagamento/conferir`, { order_nsu: id, transaction_nsu: "t-volta", slug: "fatura-da-volta", capture_method: "pix" });
        expect(r.corpo).toEqual({ situacao: "confirmado" });
        expect((await inv.get(`/api/aportes/${id}`)).corpo.status).toBe("ativo");
    });

    it("aviso de um aporte sem link nosso é ignorado, sem nem consultar a InfinitePay", async () => {
        const id = await novoAporte(inv);
        const antes = falso.conferencias.length;
        await t.anon.post("/api/pagamentos/infinitepay/webhook", { order_nsu: id, transaction_nsu: "x", invoice_slug: "qualquer" });
        await t.anon.post("/api/pagamentos/infinitepay/webhook", { order_nsu: "aporte-que-nao-existe", transaction_nsu: "x", invoice_slug: "qualquer" });
        await esperarWebhooks();
        expect(falso.conferencias.length).toBe(antes);
        expect((await inv.get(`/api/aportes/${id}`)).corpo.status).toBe("aguardando_pagamento");
    });

    it("aviso no endereço de outra empresa de pagamento é ignorado", async () => {
        const id = await novoAporte(inv);
        await inv.post(`/api/aportes/${id}/pagamento`);
        const antes = falso.conferencias.length;
        expect((await t.anon.post("/api/pagamentos/outra/webhook", { order_nsu: id, transaction_nsu: "x", invoice_slug: `slug${falso.links.length}` })).status).toBe(200);
        await esperarWebhooks();
        expect(falso.conferencias.length).toBe(antes);
        expect((await inv.get(`/api/aportes/${id}`)).corpo.status).toBe("aguardando_pagamento");
    });

    it("pago menos que o aporte: não ativa e fica na auditoria", async () => {
        const id = await novoAporte(inv, 3_000_00);
        await inv.post(`/api/aportes/${id}/pagamento`);
        falso.responder({ valorCentavos: 1_00 });
        await t.anon.post("/api/pagamentos/infinitepay/webhook", { order_nsu: id, transaction_nsu: "t2", invoice_slug: `slug${falso.links.length}` });
        await esperarWebhooks();
        falso.responder({ valorCentavos: null });
        expect((await inv.get(`/api/aportes/${id}`)).corpo.status).toBe("aguardando_pagamento");
        const log = await t.db.selectFrom("auditoria").select("acao").where("alvo_id", "=", id).execute();
        expect(log.map((l) => l.acao)).toContain("pagamento.valor_divergente");
    });

    it("webhook verdadeiro: confere na InfinitePay, ativa o aporte, guarda o comprovante e avisa no sino; repetido, não faz nada a mais", async () => {
        const id = await novoAporte(inv, 5_000_00);
        await inv.post(`/api/aportes/${id}/pagamento`);
        const slug = `slug${falso.links.length}`;
        falso.responder({ valorCentavos: 5_000_00, valorPagoCentavos: 5_400_00, metodo: "credit_card" });
        const aviso = { order_nsu: id, transaction_nsu: "t3", invoice_slug: slug, receipt_url: "https://recibo.infinitepay.io/abc", capture_method: "credit_card", amount: 5_000_00, paid_amount: 5_400_00 };
        expect((await t.anon.post("/api/pagamentos/infinitepay/webhook", aviso)).status).toBe(200);
        await esperarWebhooks();
        expect(falso.conferencias.at(-1)).toEqual({ pedidoId: id, transacaoId: "t3", referencia: slug, comprovanteUrl: "https://recibo.infinitepay.io/abc" });

        const a = (await inv.get(`/api/aportes/${id}`)).corpo;
        expect(a.status).toBe("ativo");
        // conta o valor do aporte; o pago (com juros do parcelamento) fica só registrado
        expect(a.principalCentavos).toBe(5_000_00);
        expect(a.pagamento).toMatchObject({ metodo: "credit_card", valorPagoCentavos: 5_400_00, comprovanteUrl: "https://recibo.infinitepay.io/abc" });

        const sinoInv = (await inv.get("/api/notificacoes")).corpo;
        expect(sinoInv.naoLidas).toBeGreaterThanOrEqual(1);
        expect(sinoInv.itens[0]).toMatchObject({ titulo: "Pagamento confirmado", lida: false });
        const sinoAdm = (await adm.get("/api/notificacoes")).corpo;
        expect(sinoAdm.itens[0].texto.replace(/\s/g, " ")).toBe("Paula Pagadora pagou R$ 5.000,00 via cartão.");

        const antes = (await adm.get("/api/notificacoes")).corpo.itens.length;
        await t.anon.post("/api/pagamentos/infinitepay/webhook", aviso);
        await esperarWebhooks();
        expect((await adm.get("/api/notificacoes")).corpo.itens.length).toBe(antes);

        // marcar como lidas zera o contador
        const lidas = (await inv.post("/api/notificacoes/lidas")).corpo;
        expect(lidas.naoLidas).toBe(0);
        // o aporte pago não abre outro link
        expect((await inv.post(`/api/aportes/${id}/pagamento`)).status).toBe(409);
        // nem pode ser revertido para "não pago": o dinheiro entrou
        const reverter = await adm.post(`/api/admin/aportes/${id}/nao-pago`);
        expect(reverter.status).toBe(409);
        expect(reverter.corpo.erro.codigo ?? reverter.corpo.erro.code ?? JSON.stringify(reverter.corpo)).toMatch(/pago_online/);
    });

    it("comprovante fora do domínio da InfinitePay não é guardado", async () => {
        const id = await novoAporte(inv);
        await inv.post(`/api/aportes/${id}/pagamento`);
        await t.anon.post("/api/pagamentos/infinitepay/webhook", { order_nsu: id, transaction_nsu: "t4", invoice_slug: `slug${falso.links.length}`, receipt_url: "https://golpe.exemplo/recibo" });
        await esperarWebhooks();
        const a = (await inv.get(`/api/aportes/${id}`)).corpo;
        expect(a.status).toBe("ativo");
        expect(a.pagamento.comprovanteUrl).toBeNull();
    });

    it("ao voltar do checkout, a pessoa confere o próprio pagamento na hora (sem esperar o webhook)", async () => {
        const id = await novoAporte(inv);
        await inv.post(`/api/aportes/${id}/pagamento`);
        const slug = `slug${falso.links.length}`;
        expect((await outro.post(`/api/aportes/${id}/pagamento/conferir`, { transaction_nsu: "t5", slug })).status).toBe(404);
        // a volta sem os dados do pagamento (a pessoa desistiu) não confere nada
        expect((await inv.post(`/api/aportes/${id}/pagamento/conferir`, {})).corpo).toEqual({ situacao: "sem_dados" });
        // a tela repassa os parâmetros do endereço de volta como vieram
        const r = await inv.post(`/api/aportes/${id}/pagamento/conferir`, { transaction_nsu: "t5", slug, receipt_url: "https://recibo.infinitepay.io/t5" });
        expect(r.corpo).toEqual({ situacao: "confirmado" });
        expect((await inv.get(`/api/aportes/${id}`)).corpo.status).toBe("ativo");
        expect((await inv.post(`/api/aportes/${id}/pagamento/conferir`, { transaction_nsu: "t5", slug })).corpo).toEqual({ situacao: "ja_confirmado" });
    });

    it("o admin continua confirmando à mão (TED, depósito) e a pessoa é avisada no sino", async () => {
        const id = await novoAporte(inv);
        const r = await adm.post(`/api/admin/aportes/${id}/confirmar-pagamento`);
        expect(r.status).toBe(200);
        expect(r.corpo).toMatchObject({ status: "ativo", pagamento: null });
        expect((await inv.get("/api/notificacoes")).corpo.itens[0].titulo).toBe("Pagamento confirmado");
        expect((await adm.post(`/api/admin/aportes/${id}/confirmar-pagamento`)).status).toBe(409);
    });

    it("o admin investe com a própria conta: o aporte aguarda o pagamento, ele paga pela InfinitePay e vê só os dele em ?meus=1", async () => {
        // sem investidor e sem paraMim continua sendo um lançamento incompleto
        expect((await adm.post("/api/aportes", { valorCentavos: 1_000_00 })).status).toBe(422);

        const r = await adm.post("/api/aportes", { valorCentavos: 3_000_00, paraMim: true });
        expect(r.status, JSON.stringify(r.corpo)).toBe(201);
        expect(r.corpo).toMatchObject({ status: "aguardando_pagamento", captadorNome: null, comissoes: [] });
        const id = r.corpo.id as string;

        const meus = (await adm.get("/api/aportes?meus=1")).corpo;
        expect(meus.itens.map((a: { id: string }) => a.id)).toEqual([id]);
        expect(meus).toMatchObject({ pagamentoOnline: true, consultorNome: null });
        // a lista completa da administração continua com os aportes de todos
        expect((await adm.get("/api/aportes")).corpo.itens.length).toBeGreaterThan(1);
        // o investidor não vê o aporte do admin
        expect((await inv.get(`/api/aportes/${id}`)).status).toBe(404);

        const link = await adm.post(`/api/aportes/${id}/pagamento`);
        expect(link.status, JSON.stringify(link.corpo)).toBe(200);
        expect(falso.links.at(-1)).toMatchObject({ pedidoId: id, valorCentavos: 3_000_00 });
        expect((await inv.post(`/api/aportes/${id}/pagamento`)).status).toBe(404);

        falso.responder({ valorCentavos: 3_000_00, valorPagoCentavos: 3_000_00, metodo: "pix" });
        const c = await adm.post(`/api/aportes/${id}/pagamento/conferir`, { transaction_nsu: "t6", slug: `slug${falso.links.length}` });
        expect(c.corpo).toEqual({ situacao: "confirmado" });
        expect((await adm.get(`/api/aportes/${id}`)).corpo.status).toBe("ativo");

        // saque pela conta de admin continua fechado
        expect((await adm.post("/api/saques", { valorCentavos: 100_00 })).status).toBe(403);
    });

    describe("aporte de teste de R$ 1,00: só o administrador, com a própria conta", () => {
        const MIN_PLANO = "O aporte mínimo é de R$ 1.000,00.";
        const erroDoValor = async (c: ClienteApi, corpo: object) => {
            const r = await c.post("/api/aportes", corpo);
            expect(r.status, JSON.stringify(r.corpo)).toBe(422);
            return r.corpo.erro.campos.valorCentavos as string;
        };

        it("o admin faz um aporte de R$ 1,00 para si e abre o pagamento de R$ 1,00", async () => {
            const r = await adm.post("/api/aportes", { valorCentavos: 1_00, paraMim: true });
            expect(r.status, JSON.stringify(r.corpo)).toBe(201);
            expect(r.corpo).toMatchObject({ status: "aguardando_pagamento", principalCentavos: 1_00 });
            expect((await adm.post(`/api/aportes/${r.corpo.id}/pagamento`)).status).toBe(200);
            expect(falso.links.at(-1)).toMatchObject({ pedidoId: r.corpo.id, valorCentavos: 1_00 });
        });

        it("nem o admin vai abaixo de R$ 1,00", async () => {
            expect(await erroDoValor(adm, { valorCentavos: 99, paraMim: true })).toBe("O aporte mínimo é de R$ 1,00.");
        });

        it("o investidor continua com o mínimo de R$ 1.000,00, mesmo mandando paraMim", async () => {
            expect(await erroDoValor(inv, { valorCentavos: 1_00 })).toBe(MIN_PLANO);
            expect(await erroDoValor(inv, { valorCentavos: 999_99 })).toBe(MIN_PLANO);
            expect(await erroDoValor(inv, { valorCentavos: 1_00, paraMim: true })).toBe(MIN_PLANO);
            expect(await erroDoValor(inv, { valorCentavos: 999_99, paraMim: true })).toBe(MIN_PLANO);
            // e não fica nenhum aporte abaixo do mínimo na conta dele
            const meus = (await inv.get("/api/aportes")).corpo.itens as { principalCentavos: number }[];
            expect(meus.filter((a) => a.principalCentavos < 1_000_00)).toEqual([]);
        });

        it("o admin lançando para um investidor também segue o mínimo de R$ 1.000,00", async () => {
            const investidorId = (await outro.get("/api/auth/eu")).corpo.usuario.id as string;
            expect(await erroDoValor(adm, { investidorId, valorCentavos: 1_00 })).toBe(MIN_PLANO);
            expect(await erroDoValor(adm, { investidorId, valorCentavos: 999_99 })).toBe(MIN_PLANO);
            // paraMim faz o aporte ser do próprio admin, nunca do investidor escolhido
            const r = await adm.post("/api/aportes", { investidorId, valorCentavos: 1_00, paraMim: true });
            expect(r.status).toBe(201);
            expect((await outro.get(`/api/aportes/${r.corpo.id}`)).status).toBe(404);
        });
    });

    it("o admin também confirma à mão o próprio aporte (fica na auditoria)", async () => {
        const id = (await adm.post("/api/aportes", { valorCentavos: 1_000_00, paraMim: true })).corpo.id as string;
        const r = await adm.post(`/api/admin/aportes/${id}/confirmar-pagamento`);
        expect(r.status).toBe(200);
        expect(r.corpo.status).toBe("ativo");
    });
});

describe("Pagamento online desligado (sem chave da InfinitePay)", () => {
    let d: Awaited<ReturnType<typeof criarAppTeste>>;
    beforeAll(async () => {
        d = await criarAppTeste();
    });
    afterAll(() => d.fechar());

    it("a lista diz que está desligado e o webhook só responde 200", async () => {
        const a = await d.anon.entrar(ADMIN.email, ADMIN.senha);
        expect((await a.get("/api/aportes")).corpo.pagamentoOnline).toBe(false);
        expect((await d.anon.post("/api/pagamentos/infinitepay/webhook", { order_nsu: "x" })).status).toBe(200);
    });
});

describe("Cliente da InfinitePay", () => {
    it("monta o pedido do link como a documentação pede e lê o slug da URL", async () => {
        const chamadas: { url: string; init: RequestInit }[] = [];
        const fetchFalso = (async (url: string, init: RequestInit) => {
            chamadas.push({ url, init });
            const corpo = url.endsWith("/links") ? { url: "https://checkout.infinitepay.io/elevinvest/AbC123" } : { success: true, paid: true, amount: 100000, paid_amount: 100000, capture_method: "pix" };
            return new Response(JSON.stringify(corpo), { status: 200, headers: { "content-type": "application/json" } });
        }) as unknown as typeof fetch;
        const g = criarInfinitePay({ handle: "elevinvest", chave: "chave-teste", fetch: fetchFalso });
        const link = await g.criarLink({
            pedidoId: "ap1",
            descricao: "Aporte ELEV — 12 meses",
            valorCentavos: 100000,
            cliente: { nome: "Ana", email: "ana@x.com", telefone: "(11) 98888-7777" },
            retornoUrl: "https://app/investimentos",
            webhookUrl: "https://app/api/pagamentos/infinitepay/webhook",
            validoAte: "2027-01-01T00:00:00.000Z",
        });
        expect(link).toEqual({ url: "https://checkout.infinitepay.io/elevinvest/AbC123", referencia: "AbC123" });
        const enviado = JSON.parse(String(chamadas[0]!.init.body));
        expect(chamadas[0]!.url).toBe("https://api.checkout.infinitepay.io/links");
        expect((chamadas[0]!.init.headers as Record<string, string>)["X-Api-Key"]).toBe("chave-teste");
        expect(enviado).toMatchObject({
            handle: "elevinvest",
            order_nsu: "ap1",
            items: [{ price: 100000, quantity: 1 }],
            customer: { phone_number: "+5511988887777" },
            options: { single_payment: true, require_delivery_address: false, payment_methods_enabled: ["pix", "credit_card"] },
        });
        // sem os dados de quem paga (como a ELEV faz hoje), o pedido vai sem `customer` e o checkout pede tudo
        await g.criarLink({ pedidoId: "ap2", descricao: "Aporte ELEV — 12 meses", valorCentavos: 100000, retornoUrl: "https://app/investimentos", webhookUrl: "https://app/w", validoAte: "2027-01-01T00:00:00.000Z" });
        expect(JSON.parse(String(chamadas[1]!.init.body))).not.toHaveProperty("customer");
        expect(await g.conferir({ pedidoId: "ap1", transacaoId: "t", referencia: "AbC123", comprovanteUrl: null })).toEqual({ pago: true, valorCentavos: 100000, valorPagoCentavos: 100000, metodo: "pix" });
    });
});
