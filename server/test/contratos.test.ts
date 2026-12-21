import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type ClienteApi, dadosPessoais, documentoTeste, gerarCpf, PNG_TESTE, tokenDoLink } from "../src/scripts/cliente-inject";
import { hojeIso, somarMeses } from "../src/shared/tempo";
import { ADMIN, criarAppTeste } from "./apoio";

const SENHA = "senha-teste-123";
const PDF_ASSINADO = Buffer.from("%PDF-1.4\n% contrato assinado de teste\n%%EOF", "latin1");

let t: Awaited<ReturnType<typeof criarAppTeste>>;
let adm: ClienteApi;
let inv: ClienteApi;
let outro: ClienteApi;
let outroId: string;
let consultor: ClienteApi;
let consultorId: string;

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
    const c = await criarConta("Clara Consultora", "222333444", "clara@teste.local", "liberado");
    consultor = c.cliente;
    consultorId = c.id;
    inv = (await criarConta("Caio Contrato", "333444555", "caio@teste.local", "usuario", consultorId)).cliente;
    const o = await criarConta("Olívia Outra", "444555666", "olivia@teste.local", "usuario");
    outro = o.cliente;
    outroId = o.id;
});
afterAll(() => t.fechar());

const pdfTexto = (corpo: unknown) => Buffer.from(corpo as Buffer).toString("latin1");

describe("Contrato por aporte e confirmação do pagamento", () => {
    let aporteId: string;

    it("o aporte do investidor fica aguardando pagamento: não rende, não entra no saldo nem gera comissão visível", async () => {
        const r = await inv.post("/api/aportes", { valorCentavos: 10_000_00, dataAporte: somarMeses(hojeIso(), -2) });
        expect(r.status, JSON.stringify(r.corpo)).toBe(201);
        expect(r.corpo).toMatchObject({ status: "aguardando_pagamento", pagamentoConfirmadoEm: null, contratoAssinadoEm: null });
        aporteId = r.corpo.id;
        expect((await inv.get("/api/saques")).corpo.disponivelCentavos).toBe(0);
        expect((await consultor.get("/api/equipe/comissoes")).corpo.itens ?? []).toEqual([]);
    });

    it("o contrato em PDF sai para o investidor e para o admin, com os dados do aporte; ninguém mais vê", async () => {
        const r = await inv.get(`/api/aportes/${aporteId}/contrato`);
        expect(r.status).toBe(200);
        expect(r.cabecalhos["content-type"]).toBe("application/pdf");
        expect(r.cabecalhos["content-disposition"]).toMatch(/attachment; filename="contrato-elev-\d{4}-\d{2}-\d{2}-[0-9a-f]{8}\.pdf"/);
        const texto = pdfTexto(r.corpo);
        expect(texto.startsWith("%PDF-1.4")).toBe(true);
        expect(texto).toContain("Caio Contrato");
        expect(texto).toContain("R$ 10.000,00");
        expect(texto).toContain("Pagamento ainda n\xe3o confirmado");
        expect(texto).not.toMatch(/\d{3}\.\d{3}\.\d{3}-\d{2}/); // CPF sempre mascarado
        expect((await adm.get(`/api/aportes/${aporteId}/contrato`)).status).toBe(200);
        expect((await outro.get(`/api/aportes/${aporteId}/contrato`)).status).toBe(404);
        expect((await consultor.get(`/api/aportes/${aporteId}/contrato`)).status).toBe(404); // perfil único: quem indicou também só vê os próprios aportes
    });

    it("o admin confirma o pagamento uma vez: o aporte passa a render e a comissão aparece para o consultor", async () => {
        expect((await inv.post(`/api/admin/aportes/${aporteId}/confirmar-pagamento`)).status).toBe(403);
        const r = await adm.post(`/api/admin/aportes/${aporteId}/confirmar-pagamento`);
        expect(r.status, JSON.stringify(r.corpo)).toBe(200);
        expect(r.corpo.status).toBe("ativo");
        expect(r.corpo.pagamentoConfirmadoEm).toBeTruthy();
        expect((await adm.post(`/api/admin/aportes/${aporteId}/confirmar-pagamento`)).status).toBe(409);
        expect((await adm.post("/api/admin/aportes/nao-existe/confirmar-pagamento")).status).toBe(404);
        expect((await inv.get("/api/saques")).corpo.disponivelCentavos).toBe(2 * 300_00);
        expect((await consultor.get("/api/equipe/comissoes")).corpo.itens).toHaveLength(1);
        expect(pdfTexto((await inv.get(`/api/aportes/${aporteId}/contrato`)).corpo)).toContain("Pagamento confirmado pela ELEV");
    });

    it("aporte lançado pelo admin já entra ativo", async () => {
        const r = await adm.post("/api/aportes", { investidorId: outroId, valorCentavos: 1_000_00 });
        expect(r.status, JSON.stringify(r.corpo)).toBe(201);
        expect(r.corpo.status).toBe("ativo");
    });

    it("o admin anexa o contrato assinado (só PDF); o investidor baixa; antes disso, 404", async () => {
        expect((await inv.get(`/api/aportes/${aporteId}/contrato-assinado`)).status).toBe(404);
        const png = await adm.formulario(`/api/admin/aportes/${aporteId}/contrato-assinado`, {}, { nome: "foto.png", conteudo: PNG_TESTE, tipo: "image/png" });
        expect(png.status).toBe(422);
        expect(png.corpo.erro.campos.documento).toMatch(/PDF/);
        const semArquivo = await adm.formulario(`/api/admin/aportes/${aporteId}/contrato-assinado`, {});
        expect(semArquivo.status).toBe(422);
        expect((await inv.formulario(`/api/admin/aportes/${aporteId}/contrato-assinado`, {}, { nome: "c.pdf", conteudo: PDF_ASSINADO, tipo: "application/pdf" })).status).toBe(403);

        const ok = await adm.formulario(`/api/admin/aportes/${aporteId}/contrato-assinado`, {}, { nome: "assinado.pdf", conteudo: PDF_ASSINADO, tipo: "application/pdf" });
        expect(ok.status, JSON.stringify(ok.corpo)).toBe(200);
        expect(ok.corpo.contratoAssinadoEm).toBeTruthy();

        const baixado = await inv.get(`/api/aportes/${aporteId}/contrato-assinado`);
        expect(baixado.status).toBe(200);
        expect(baixado.cabecalhos["content-disposition"]).toMatch(/-assinado\.pdf"/);
        expect(Buffer.from(baixado.corpo).equals(PDF_ASSINADO)).toBe(true);
        expect((await outro.get(`/api/aportes/${aporteId}/contrato-assinado`)).status).toBe(404);
    });
});

describe("Aporte que não foi pago", () => {
    let aporteId: string;
    const ids = async (c: ClienteApi, url = "/api/aportes") => ((await c.get(url)).corpo.itens as { id: string }[]).map((a) => a.id);

    it("o admin marca como não pago: some das listas do admin e do investidor e vai para a lista à parte", async () => {
        const r = await inv.post("/api/aportes", { valorCentavos: 3_000_00 });
        expect(r.status, JSON.stringify(r.corpo)).toBe(201);
        aporteId = r.corpo.id;
        expect((await inv.post(`/api/admin/aportes/${aporteId}/nao-pago`)).status).toBe(403);

        const m = await adm.post(`/api/admin/aportes/${aporteId}/nao-pago`);
        expect(m.status, JSON.stringify(m.corpo)).toBe(200);
        expect(m.corpo.status).toBe("nao_pago");
        expect(await ids(adm)).not.toContain(aporteId);
        expect(await ids(inv)).not.toContain(aporteId);
        expect(await ids(adm, "/api/aportes?naoPagos=1")).toEqual([aporteId]);
        expect(await ids(inv, "/api/aportes?naoPagos=1")).not.toContain(aporteId); // só o admin vê a lista à parte
        expect((await adm.post(`/api/admin/aportes/${aporteId}/nao-pago`)).status).toBe(200); // de novo não faz nada
    });

    it("não pago não confirma nem gera link de pagamento; desfazendo, volta a aguardar", async () => {
        const c = await adm.post(`/api/admin/aportes/${aporteId}/confirmar-pagamento`);
        expect(c.status).toBe(409);
        expect(c.corpo.erro.mensagem ?? c.corpo.erro.message ?? JSON.stringify(c.corpo)).toMatch(/não pago/);

        const d = await adm.post(`/api/admin/aportes/${aporteId}/desfazer-nao-pago`);
        expect(d.status).toBe(200);
        expect(d.corpo.status).toBe("aguardando_pagamento");
        expect(await ids(adm)).toContain(aporteId);
        expect(await ids(adm, "/api/aportes?naoPagos=1")).toEqual([]);
    });

    it("aporte confirmado à mão pode ser revertido: sai das listas e para de contar no saldo", async () => {
        const r = await adm.post("/api/aportes", { investidorId: outroId, valorCentavos: 1_000_00, dataAporte: somarMeses(hojeIso(), -2) });
        expect(r.corpo.status).toBe("ativo");
        const antes = (await outro.get("/api/saques")).corpo.disponivelCentavos;
        expect(antes).toBeGreaterThan(0);
        const m = await adm.post(`/api/admin/aportes/${r.corpo.id}/nao-pago`);
        expect(m.status, JSON.stringify(m.corpo)).toBe(200);
        expect(m.corpo).toMatchObject({ status: "nao_pago", pagamentoConfirmadoEm: null });
        expect(await ids(outro)).not.toContain(r.corpo.id);
        expect((await outro.get("/api/saques")).corpo.disponivelCentavos).toBe(antes - 60_00); // 2 meses × 3% de R$ 1.000
        expect((await adm.post("/api/admin/aportes/nao-existe/nao-pago")).status).toBe(404);
    });
});
