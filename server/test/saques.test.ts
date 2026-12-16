import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type ClienteApi, dadosPessoais, documentoTeste, gerarCpf, tokenDoLink } from "../src/scripts/cliente-inject";
import { hojeIso, somarMeses } from "../src/shared/tempo";
import { ADMIN, criarAppTeste } from "./apoio";

const SENHA = "senha-teste-123";
let t: Awaited<ReturnType<typeof criarAppTeste>>;
let adm: ClienteApi;
let inv: ClienteApi;
let consultor: ClienteApi;

const criarConta = async (nome: string, base9: string, email: string, perfil: "usuario" | "liberado") => {
    const c = await adm.formulario("/api/admin/contas", { ...dadosPessoais(nome, gerarCpf(base9), email), perfil: "usuario", consentimentoDeclarado: "true" }, documentoTeste());
    expect(c.status, JSON.stringify(c.corpo)).toBe(201);
    // perfil único: "liberado" = conta com a comissão liberada pelo admin (como os consultores de antes)
    if (perfil === "liberado") expect((await adm.patch(`/api/admin/contas/${c.corpo.contaId}`, { comissaoLiberada: true })).status).toBe(200);
    await t.anon.post("/api/auth/senha", { token: tokenDoLink(c.corpo.linkDefinirSenha), senha: SENHA });
    return { id: c.corpo.contaId as string, cliente: await t.anon.entrar(email, SENHA) };
};

beforeAll(async () => {
    t = await criarAppTeste();
    adm = await t.anon.entrar(ADMIN.email, ADMIN.senha);
    const i = await criarConta("Sara Saque", "482117300", "sara@teste.local", "usuario");
    inv = i.cliente;
    consultor = (await criarConta("Caio Consultor", "123123123", "caio@teste.local", "liberado")).cliente;
    // R$ 10.000 há 3 meses: 3 × R$ 300 creditados. R$ 1.000 há 13 meses: vencido, 12 × R$ 30 + o capital de volta.
    for (const [valor, meses] of [[10_000_00, 3], [1_000_00, 13]] as const) {
        const r = await adm.post("/api/aportes", { investidorId: i.id, valorCentavos: valor, dataAporte: somarMeses(hojeIso(), -meses) });
        expect(r.status, JSON.stringify(r.corpo)).toBe(201);
    }
});
afterAll(() => t.fechar());

describe("Saque do investidor", () => {
    it("disponível = rendimentos creditados + capital dos contratos vencidos; chaves Pix só da própria conta", async () => {
        const r = await inv.get("/api/saques");
        expect(r.status).toBe(200);
        expect(r.corpo.rendimentosCentavos).toBe(900_00 + 360_00);
        expect(r.corpo.capitalLiberadoCentavos).toBe(1_000_00);
        expect(r.corpo.disponivelCentavos).toBe(2_260_00);
        expect(r.corpo.taxaCentavos).toBe(0);
        expect(r.corpo.chaves).toEqual([
            { tipo: "cpf", mascara: expect.stringMatching(/^\*\*\*\.\d{3}\.\d{3}-\*\*$/) },
            { tipo: "email", mascara: "sa***@teste.local" },
        ]);
        expect(r.corpo.pedidos).toEqual([]);
    });

    it("não passa do disponível, respeita o mínimo de R$ 100 e não aceita chave de fora da conta", async () => {
        const acima = await inv.post("/api/saques", { valorCentavos: 2_260_01, chavePix: "cpf" });
        expect(acima.status).toBe(422);
        expect(acima.corpo.erro.campos.valorCentavos).toMatch(/disponível/);
        const pouco = await inv.post("/api/saques", { valorCentavos: 99_99, chavePix: "cpf" });
        expect(pouco.status).toBe(422);
        expect(pouco.corpo.erro.campos.valorCentavos).toMatch(/mínimo/);
        expect((await inv.get("/api/saques")).corpo.minimoCentavos).toBe(100_00);
        expect((await inv.post("/api/saques", { valorCentavos: 100_00, chavePix: "telefone" })).status).toBe(422);
        expect((await inv.post("/api/saques", { valorCentavos: 0, chavePix: "cpf" })).status).toBe(422);
    });

    it("o pedido sai do disponível na hora; com um pedido aberto, não dá para pedir outro", async () => {
        const r1 = await inv.post("/api/saques", { valorCentavos: 1_260_00, chavePix: "cpf" });
        expect(r1.status, JSON.stringify(r1.corpo)).toBe(201);
        expect(r1.corpo).toMatchObject({ tipo: "rendimento", status: "pendente", chavePixTipo: "cpf" });
        const r2 = await inv.post("/api/saques", { valorCentavos: 500_00, chavePix: "email" });
        expect(r2.status).toBe(409);
        expect(r2.corpo.erro.codigo).toBe("saque_em_aberto");
        const agora = (await inv.get("/api/saques")).corpo;
        expect(agora).toMatchObject({ disponivelCentavos: 1_000_00, temPedidoAberto: true });
        expect(agora.pedidos).toHaveLength(1);
    });

    it("admin não pede saque; consultor sem comissão creditada não tem saldo; investidor não vê a fila", async () => {
        const semSaldo = await consultor.post("/api/saques", { valorCentavos: 100_00, chavePix: "cpf" });
        expect(semSaldo.status).toBe(422);
        expect(semSaldo.corpo.erro.campos.valorCentavos).toMatch(/ainda não tem saldo/);
        expect((await adm.post("/api/saques", { valorCentavos: 100_00, chavePix: "cpf" })).status).toBe(403);
        expect((await inv.get("/api/admin/saques")).status).toBe(403);
        expect((await t.anon.get("/api/saques")).status).toBe(401);
    });
});

describe("Fila de saques do admin", () => {
    it("lista os pendentes com a chave completa e os totais do topo", async () => {
        const r = await adm.get("/api/admin/saques?status=pendente");
        expect(r.status).toBe(200);
        expect(r.corpo.itens).toHaveLength(1);
        expect(r.corpo.itens[0]).toMatchObject({ usuarioNome: "Sara Saque", chavePix: expect.stringMatching(/^\d{3}\.\d{3}\.\d{3}-\d{2}$/) });
        expect(r.corpo.resumo).toMatchObject({ pendentes: 1, pendentesCentavos: 1_260_00, pagosMes: 0 });
    });

    it("recusar exige motivo, devolve o valor ao disponível e libera um novo pedido", async () => {
        const [pedido] = (await adm.get("/api/admin/saques?status=pendente")).corpo.itens;
        expect((await adm.post(`/api/admin/saques/${pedido.id}/recusar`, {})).status).toBe(422);
        const r = await adm.post(`/api/admin/saques/${pedido.id}/recusar`, { motivo: "Chave Pix divergente" });
        expect(r.corpo).toEqual({ id: pedido.id, status: "recusado" });
        const minha = (await inv.get("/api/saques")).corpo;
        expect(minha).toMatchObject({ disponivelCentavos: 2_260_00, temPedidoAberto: false });
        expect(minha.pedidos.find((p: { id: string }) => p.id === pedido.id)).toMatchObject({ status: "recusado", motivoRecusa: "Chave Pix divergente" });
    });

    it("dois pedidos ao mesmo tempo: só um entra", async () => {
        const [a, b] = await Promise.all([
            inv.post("/api/saques", { valorCentavos: 500_00, chavePix: "cpf" }),
            inv.post("/api/saques", { valorCentavos: 500_00, chavePix: "cpf" }),
        ]);
        expect([a.status, b.status].sort()).toEqual([201, 409]);
        expect((await inv.get("/api/saques")).corpo.disponivelCentavos).toBe(1_760_00);
    });

    it("aprovado ainda conta como aberto; pago libera o próximo; acima do rendimento livre vira saque de vencimento", async () => {
        const [pedido] = (await adm.get("/api/admin/saques?status=pendente")).corpo.itens;
        expect((await adm.post(`/api/admin/saques/${pedido.id}/aprovar`)).corpo.status).toBe("aprovado");
        expect((await adm.get("/api/admin/saques?status=aprovado")).corpo.itens.map((s: { id: string }) => s.id)).toEqual([pedido.id]);
        expect((await inv.post("/api/saques", { valorCentavos: 100_00, chavePix: "cpf" })).status).toBe(409);

        expect((await adm.post(`/api/admin/saques/${pedido.id}/pagar`)).corpo.status).toBe("pago");
        expect((await adm.post(`/api/admin/saques/${pedido.id}/pagar`)).status).toBe(409);
        const fila = (await adm.get("/api/admin/saques?status=pago")).corpo;
        expect(fila.itens).toHaveLength(1);
        expect(fila.resumo).toMatchObject({ pendentes: 0, pagosMes: 1, pagosMesCentavos: 500_00 });

        // rendimento livre agora: 1.260 - 500 = 760; pedir 1.000 usa capital vencido
        const prox = await inv.post("/api/saques", { valorCentavos: 1_000_00, chavePix: "email" });
        expect(prox.status, JSON.stringify(prox.corpo)).toBe(201);
        expect(prox.corpo).toMatchObject({ tipo: "vencimento", chavePix: "sa***@teste.local" });
        expect((await inv.get("/api/saques")).corpo.disponivelCentavos).toBe(760_00);
        expect((await adm.post("/api/admin/saques/nao-existe/pagar")).status).toBe(404);
    });
});
