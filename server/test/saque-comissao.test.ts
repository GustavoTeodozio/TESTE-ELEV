import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type ClienteApi, dadosPessoais, documentoTeste, gerarCpf, tokenDoLink } from "../src/scripts/cliente-inject";
import { hojeIso, somarMeses } from "../src/shared/tempo";
import { ADMIN, criarAppTeste } from "./apoio";

const SENHA = "senha-teste-123";
let t: Awaited<ReturnType<typeof criarAppTeste>>;
let adm: ClienteApi;
let consultor: ClienteApi;
let investidorId: string;

const criarConta = async (nome: string, base9: string, email: string, perfil: "usuario" | "liberado", indicadorId?: string) => {
    const c = await adm.formulario(
        "/api/admin/contas",
        { ...dadosPessoais(nome, gerarCpf(base9), email), perfil: "usuario", consentimentoDeclarado: "true", ...(indicadorId ? { indicadorId } : {}) },
        documentoTeste(),
    );
    expect(c.status, JSON.stringify(c.corpo)).toBe(201);
    // perfil único: "liberado" = conta com a comissão liberada pelo admin (como os consultores de antes)
    if (perfil === "liberado") expect((await adm.patch(`/api/admin/contas/${c.corpo.contaId}`, { comissaoLiberada: true })).status).toBe(200);
    await t.anon.post("/api/auth/senha", { token: tokenDoLink(c.corpo.linkDefinirSenha), senha: SENHA });
    return { id: c.corpo.contaId as string, cliente: await t.anon.entrar(email, SENHA) };
};

beforeAll(async () => {
    t = await criarAppTeste();
    adm = await t.anon.entrar(ADMIN.email, ADMIN.senha);
    const c = await criarConta("Cássia Comissão", "555666777", "cassia@teste.local", "liberado");
    consultor = c.cliente;
    investidorId = (await criarConta("Iuri Investe", "666777888", "iuri@teste.local", "usuario", c.id)).id;
});
afterAll(() => t.fechar());

describe("Saque com comissão (perfil único)", () => {
    it("saldo = parcela inicial + parcelas mensais já creditadas, só de aportes confirmados", async () => {
        // R$ 100.000 há 3 meses, lançado pelo admin (já confirmado): captador 5% uma vez (R$ 5.000) + 20% de R$ 3.000/mês = R$ 600 × 3
        expect((await adm.post("/api/aportes", { investidorId, valorCentavos: 100_000_00, dataAporte: somarMeses(hojeIso(), -3) })).status).toBe(201);
        // aporte aguardando pagamento não entra
        const iuri = await t.anon.entrar("iuri@teste.local", SENHA);
        expect((await iuri.post("/api/aportes", { valorCentavos: 50_000_00, dataAporte: somarMeses(hojeIso(), -2) })).corpo.status).toBe("aguardando_pagamento");
        const r = await consultor.get("/api/saques");
        expect(r.status).toBe(200);
        expect(r.corpo).toMatchObject({ comissoesCentavos: 5_000_00 + 3 * 600_00, rendimentosCentavos: 0, disponivelCentavos: 6_800_00, capitalLiberadoCentavos: 0 });
    });

    it("o pedido entra na fila como Comissão e sai do disponível; não passa do saldo", async () => {
        expect((await consultor.patch("/api/conta/pix", { tipo: "email", chave: "cassia@banco.com", senha: SENHA })).status).toBe(200);
        expect((await consultor.post("/api/saques", { valorCentavos: 6_800_01 })).status).toBe(422);
        const ok = await consultor.post("/api/saques", { valorCentavos: 2_000_00 });
        expect(ok.status, JSON.stringify(ok.corpo)).toBe(201);
        expect(ok.corpo).toMatchObject({ tipo: "comissao", status: "pendente", chavePixTipo: "email", taxaCentavos: 5_00, recebeCentavos: 1_995_00 });
        expect((await consultor.get("/api/saques")).corpo.disponivelCentavos).toBe(4_800_00);
        const fila = (await adm.get("/api/admin/saques?status=pendente")).corpo;
        expect(fila.itens).toEqual([expect.objectContaining({ tipo: "comissao", usuarioNome: "Cássia Comissão", valorCentavos: 2_000_00 })]);
        // o investidor indicado não recebe as comissões de quem o indicou
        expect((await (await t.anon.entrar("iuri@teste.local", SENHA)).get("/api/saques")).corpo.comissoesCentavos).toBe(0);
    });

    it("sem liberação do admin a comissão fica guardada: aparece na equipe, mas só entra no saque depois de liberada", async () => {
        const n = await criarConta("Nina Nova", "777888999", "nina@teste.local", "usuario");
        const indicado = await criarConta("Otto Indicado", "888999000", "otto@teste.local", "usuario", n.id);
        expect((await adm.post("/api/aportes", { investidorId: indicado.id, valorCentavos: 100_000_00, dataAporte: somarMeses(hojeIso(), -1) })).status).toBe(201);

        const equipe = (await n.cliente.get("/api/equipe/comissoes")).corpo;
        expect(equipe).toMatchObject({ liberada: false });
        expect(equipe.itens).toHaveLength(1);
        expect((await n.cliente.get("/api/saques")).corpo).toMatchObject({ comissoesCentavos: 0, disponivelCentavos: 0 });
        expect((await n.cliente.post("/api/saques", { valorCentavos: 100_00 })).status).toBe(422);

        // só o admin libera; a comissão guardada entra inteira no saldo
        expect((await n.cliente.patch(`/api/admin/contas/${n.id}`, { comissaoLiberada: true })).status).toBe(403);
        expect((await adm.patch(`/api/admin/contas/${n.id}`, { comissaoLiberada: true })).status).toBe(200);
        expect((await n.cliente.get("/api/equipe/comissoes")).corpo.liberada).toBe(true);
        expect((await n.cliente.get("/api/saques")).corpo).toMatchObject({ comissoesCentavos: 5_000_00 + 600_00, disponivelCentavos: 5_600_00 });
        // e a lista do admin mostra a liberação
        const contas = (await adm.get("/api/admin/contas")).corpo.itens;
        expect(contas.find((c: { id: string }) => c.id === n.id)).toMatchObject({ comissaoLiberada: 1 });
    });
});
