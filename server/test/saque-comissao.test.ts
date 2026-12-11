import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type ClienteApi, dadosPessoais, documentoTeste, gerarCpf, tokenDoLink } from "../src/scripts/cliente-inject";
import { hojeIso, somarMeses } from "../src/shared/tempo";
import { ADMIN, criarAppTeste } from "./apoio";

const SENHA = "senha-teste-123";
let t: Awaited<ReturnType<typeof criarAppTeste>>;
let adm: ClienteApi;
let consultor: ClienteApi;
let investidorId: string;

const criarConta = async (nome: string, base9: string, email: string, perfil: "usuario" | "consultor", indicadorId?: string) => {
    const c = await adm.formulario(
        "/api/admin/contas",
        { ...dadosPessoais(nome, gerarCpf(base9), email), perfil, consentimentoDeclarado: "true", ...(indicadorId ? { indicadorId } : {}) },
        documentoTeste(),
    );
    expect(c.status, JSON.stringify(c.corpo)).toBe(201);
    await t.anon.post("/api/auth/senha", { token: tokenDoLink(c.corpo.linkDefinirSenha), senha: SENHA });
    return { id: c.corpo.contaId as string, cliente: await t.anon.entrar(email, SENHA) };
};

beforeAll(async () => {
    t = await criarAppTeste();
    adm = await t.anon.entrar(ADMIN.email, ADMIN.senha);
    const c = await criarConta("Cássia Comissão", "555666777", "cassia@teste.local", "consultor");
    consultor = c.cliente;
    investidorId = (await criarConta("Iuri Investe", "666777888", "iuri@teste.local", "usuario", c.id)).id;
});
afterAll(() => t.fechar());

describe("Saque de comissão do consultor", () => {
    it("saldo = parcela inicial + parcelas mensais já creditadas, só de aportes confirmados", async () => {
        // R$ 100.000 há 3 meses, lançado pelo admin (já confirmado): captador 5% uma vez (R$ 5.000) + 20% de R$ 3.000/mês = R$ 600 × 3
        expect((await adm.post("/api/aportes", { investidorId, valorCentavos: 100_000_00, dataAporte: somarMeses(hojeIso(), -3) })).status).toBe(201);
        // aporte aguardando pagamento não entra
        const iuri = await t.anon.entrar("iuri@teste.local", SENHA);
        expect((await iuri.post("/api/aportes", { valorCentavos: 50_000_00, dataAporte: somarMeses(hojeIso(), -2) })).corpo.status).toBe("aguardando_pagamento");
        const r = await consultor.get("/api/saques");
        expect(r.status).toBe(200);
        expect(r.corpo).toMatchObject({ origem: "comissoes", rendimentosCentavos: 5_000_00 + 3 * 600_00, disponivelCentavos: 6_800_00, capitalLiberadoCentavos: 0 });
    });

    it("o pedido entra na fila como Comissão e sai do disponível; não passa do saldo", async () => {
        expect((await consultor.post("/api/saques", { valorCentavos: 6_800_01, chavePix: "cpf" })).status).toBe(422);
        const ok = await consultor.post("/api/saques", { valorCentavos: 2_000_00, chavePix: "email" });
        expect(ok.status, JSON.stringify(ok.corpo)).toBe(201);
        expect(ok.corpo).toMatchObject({ tipo: "comissao", status: "pendente", chavePixTipo: "email" });
        expect((await consultor.get("/api/saques")).corpo.disponivelCentavos).toBe(4_800_00);
        const fila = (await adm.get("/api/admin/saques?status=pendente")).corpo;
        expect(fila.itens).toEqual([expect.objectContaining({ tipo: "comissao", usuarioNome: "Cássia Comissão", valorCentavos: 2_000_00 })]);
        // o investidor continua com o próprio saldo, separado
        expect((await (await t.anon.entrar("iuri@teste.local", SENHA)).get("/api/saques")).corpo.origem).toBe("rendimentos");
    });
});
