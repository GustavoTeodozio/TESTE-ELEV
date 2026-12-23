import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type ClienteApi, dadosPessoais, documentoTeste, gerarCpf, PNG_TESTE, tokenDoLink } from "../src/scripts/cliente-inject";
import { ADMIN, criarAppTeste } from "./apoio";

const SENHA = "senha-teste-123";
const PDF_CARTA = Buffer.from("%PDF-1.4\n% carta fianca de teste\n%%EOF", "latin1");
const PDF_NOVA = Buffer.from("%PDF-1.4\n% carta fianca trocada\n%%EOF", "latin1");
const pdf = (conteudo = PDF_CARTA) => ({ nome: "carta.pdf", conteudo, tipo: "application/pdf" });

let t: Awaited<ReturnType<typeof criarAppTeste>>;
let adm: ClienteApi;
let inv: ClienteApi;
let outro: ClienteApi;

const criarConta = async (nome: string, base9: string, email: string) => {
    const c = await adm.formulario("/api/admin/contas", { ...dadosPessoais(nome, gerarCpf(base9), email), perfil: "usuario", consentimentoDeclarado: "true" }, documentoTeste());
    expect(c.status, JSON.stringify(c.corpo)).toBe(201);
    await t.anon.post("/api/auth/senha", { token: tokenDoLink(c.corpo.linkDefinirSenha), senha: SENHA });
    return await t.anon.entrar(email, SENHA);
};

beforeAll(async () => {
    t = await criarAppTeste();
    adm = await t.anon.entrar(ADMIN.email, ADMIN.senha);
    inv = await criarConta("Fernanda Fiança", "555666777", "fernanda@teste.local");
    outro = await criarConta("Otávio Outro", "666777888", "otavio@teste.local");
});
afterAll(() => t.fechar());

describe("Carta fiança por aporte", () => {
    let aporteId: string;
    let cartaId: string;

    it("sem aporte confirmado, não há o que pedir; aporte aguardando pagamento é recusado", async () => {
        expect((await inv.get("/api/cartas-fianca")).corpo).toMatchObject({ prazoDias: 7, itens: [] });
        const a = await inv.post("/api/aportes", { valorCentavos: 5_000_00 });
        expect(a.status, JSON.stringify(a.corpo)).toBe(201);
        aporteId = a.corpo.id;
        const r = await inv.post("/api/cartas-fianca", { aporteId });
        expect(r.status).toBe(409);
        expect(r.corpo.erro.codigo).toBe("aporte_nao_confirmado");
    });

    it("com o pagamento confirmado, o investidor pede; não pede duas vezes; outra pessoa não pede pelo aporte dele", async () => {
        expect((await adm.post(`/api/admin/aportes/${aporteId}/confirmar-pagamento`)).status).toBe(200);
        expect((await inv.get("/api/cartas-fianca")).corpo.itens).toEqual([expect.objectContaining({ aporteId, valorCentavos: 5_000_00, carta: null })]);
        expect((await outro.post("/api/cartas-fianca", { aporteId })).status).toBe(404);
        expect((await adm.post("/api/cartas-fianca", { aporteId })).status).toBe(403);
        const r = await inv.post("/api/cartas-fianca", { aporteId });
        expect(r.status, JSON.stringify(r.corpo)).toBe(201);
        expect(r.corpo).toMatchObject({ aporteId, status: "pendente", liberadaEm: null });
        cartaId = r.corpo.id;
        const de_novo = await inv.post("/api/cartas-fianca", { aporteId });
        expect(de_novo.status).toBe(409);
        expect(de_novo.corpo.erro.codigo).toBe("carta_ja_pedida");
        expect((await inv.get("/api/cartas-fianca")).corpo.itens[0].carta).toMatchObject({ id: cartaId, status: "pendente" });
    });

    it("o admin vê o pedido e recebe o aviso no sino; o investidor não vê a fila", async () => {
        expect((await inv.get("/api/admin/cartas-fianca")).status).toBe(403);
        const fila = await adm.get("/api/admin/cartas-fianca");
        expect(fila.corpo.pendentes).toBe(1);
        expect(fila.corpo.itens).toEqual([expect.objectContaining({ id: cartaId, status: "pendente", usuarioNome: "Fernanda Fiança", valorCentavos: 5_000_00 })]);
        const sino = await adm.get("/api/notificacoes");
        expect(sino.corpo.itens.some((n: { titulo: string }) => n.titulo === "Carta fiança pedida")).toBe(true);
    });

    it("antes de liberar, ninguém baixa; o admin só aceita PDF", async () => {
        expect((await inv.get(`/api/cartas-fianca/${cartaId}/pdf`)).status).toBe(404);
        const png = await adm.formulario(`/api/admin/cartas-fianca/${cartaId}/anexar`, {}, { nome: "foto.png", conteudo: PNG_TESTE, tipo: "image/png" });
        expect(png.status).toBe(422);
        expect(png.corpo.erro.campos.documento).toMatch(/PDF/);
        expect((await adm.formulario(`/api/admin/cartas-fianca/${cartaId}/anexar`, {})).status).toBe(422);
        expect((await inv.formulario(`/api/admin/cartas-fianca/${cartaId}/anexar`, {}, pdf())).status).toBe(403);
    });

    it("o admin anexa o PDF: a carta fica disponível, o investidor é avisado e baixa; outra pessoa não", async () => {
        const r = await adm.formulario(`/api/admin/cartas-fianca/${cartaId}/anexar`, {}, pdf());
        expect(r.status, JSON.stringify(r.corpo)).toBe(200);
        expect(r.corpo.status).toBe("disponivel");
        const minha = (await inv.get("/api/cartas-fianca")).corpo.itens[0].carta;
        expect(minha.status).toBe("disponivel");
        expect(minha.liberadaEm).toBeTruthy();
        const baixado = await inv.get(`/api/cartas-fianca/${cartaId}/pdf`);
        expect(baixado.status).toBe(200);
        expect(baixado.cabecalhos["content-type"]).toBe("application/pdf");
        expect(baixado.cabecalhos["content-disposition"]).toMatch(/attachment; filename="carta-fianca-elev-[0-9a-f-]{8}\.pdf"/);
        expect(Buffer.from(baixado.corpo).equals(PDF_CARTA)).toBe(true);
        expect((await adm.get(`/api/cartas-fianca/${cartaId}/pdf`)).status).toBe(200);
        expect((await outro.get(`/api/cartas-fianca/${cartaId}/pdf`)).status).toBe(404);
        expect((await inv.get("/api/notificacoes")).corpo.itens.some((n: { titulo: string }) => n.titulo === "Carta fiança disponível")).toBe(true);
        expect((await inv.post("/api/cartas-fianca", { aporteId })).status).toBe(409);
    });

    it("o admin pode trocar o PDF; não recusa uma carta já liberada", async () => {
        expect((await adm.formulario(`/api/admin/cartas-fianca/${cartaId}/anexar`, {}, pdf(PDF_NOVA))).status).toBe(200);
        expect(Buffer.from((await inv.get(`/api/cartas-fianca/${cartaId}/pdf`)).corpo).equals(PDF_NOVA)).toBe(true);
        expect((await adm.post(`/api/admin/cartas-fianca/${cartaId}/recusar`, { motivo: "Teste de recusa" })).status).toBe(409);
    });

    it("recusada com motivo, a pessoa vê o motivo e pode pedir de novo", async () => {
        const b = await inv.post("/api/aportes", { valorCentavos: 2_000_00 });
        await adm.post(`/api/admin/aportes/${b.corpo.id}/confirmar-pagamento`);
        const pedido = await inv.post("/api/cartas-fianca", { aporteId: b.corpo.id });
        expect(pedido.status).toBe(201);
        expect((await adm.post(`/api/admin/cartas-fianca/${pedido.corpo.id}/recusar`, { motivo: "" })).status).toBe(422);
        const r = await adm.post(`/api/admin/cartas-fianca/${pedido.corpo.id}/recusar`, { motivo: "Aporte em análise pela seguradora." });
        expect(r.status, JSON.stringify(r.corpo)).toBe(200);
        expect((await adm.formulario(`/api/admin/cartas-fianca/${pedido.corpo.id}/anexar`, {}, pdf())).status).toBe(409);
        const item = (await inv.get("/api/cartas-fianca")).corpo.itens.find((i: { aporteId: string }) => i.aporteId === b.corpo.id);
        expect(item.carta).toMatchObject({ status: "recusada", motivoRecusa: "Aporte em análise pela seguradora." });
        expect((await inv.post("/api/cartas-fianca", { aporteId: b.corpo.id })).status).toBe(201);
        const filtradas = await adm.get("/api/admin/cartas-fianca?status=todas");
        expect(filtradas.corpo.itens).toHaveLength(3);
        expect((await adm.get("/api/admin/cartas-fianca?status=recusada")).corpo.itens).toHaveLength(1);
    });
});
