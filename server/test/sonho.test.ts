import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { META_DO_SONHO } from "../src/modulos/conta/sonho";
import { type ClienteApi, dadosPessoais, documentoTeste, gerarCpf, tokenDoLink } from "../src/scripts/cliente-inject";
import { ADMIN, criarAppTeste } from "./apoio";

const SENHA = "senha-teste-123";
let t: Awaited<ReturnType<typeof criarAppTeste>>;
let adm: ClienteApi;
let eu: ClienteApi;
let link: string;

/** Cadastro pelo link da pessoa; devolve o id da solicitação. */
const indicar = async (n: number) => {
    const email = `indicado${n}@teste.local`;
    const r = await t.anon.formulario(`/api/convites/${link.split("/convite/")[1]}/cadastro`, dadosPessoais(`Indicado ${"ABCDE"[n]}`, gerarCpf(`81020300${n}`), email), documentoTeste());
    expect(r.status, JSON.stringify(r.corpo)).toBe(201);
    return (await adm.get("/api/admin/solicitacoes")).corpo.itens.find((s: any) => s.email === email).id as string;
};

beforeAll(async () => {
    t = await criarAppTeste();
    adm = await t.anon.entrar(ADMIN.email, ADMIN.senha);
    const c = await adm.formulario("/api/admin/contas", { ...dadosPessoais("Sonia Sonhadora", gerarCpf("707808909"), "sonia@teste.local"), perfil: "usuario", consentimentoDeclarado: "true" }, documentoTeste());
    await t.anon.post("/api/auth/senha", { token: tokenDoLink(c.corpo.linkDefinirSenha), senha: SENHA });
    eu = await t.anon.entrar("sonia@teste.local", SENHA);
    link = (await eu.get("/api/equipe/links")).corpo.link;
});
afterAll(() => t.fechar());

describe("Sonho da pessoa", () => {
    it("começa sem resposta, exige sessão e só aceita os quatro sonhos", async () => {
        expect((await t.anon.get("/api/conta/sonho")).status).toBe(401);
        expect((await eu.get("/api/conta/sonho")).corpo).toEqual({ sonho: null, indicados: 0, meta: 0, pct: 0 });
        expect((await eu.patch("/api/conta/sonho", { sonho: "iate" })).status).toBe(422);
    });

    it("a barra cresce só com indicação aprovada, e trocar o sonho muda a meta", async () => {
        expect((await eu.patch("/api/conta/sonho", { sonho: "moto" })).corpo).toEqual({ sonho: "moto", indicados: 0, meta: META_DO_SONHO.moto, pct: 0 });
        const id = await indicar(1);
        await indicar(2); // fica em análise: não conta
        expect((await eu.get("/api/conta/sonho")).corpo.indicados).toBe(0);
        const ap = await adm.post(`/api/admin/solicitacoes/${id}/aprovar`, {});
        expect(ap.status, JSON.stringify(ap.corpo)).toBeLessThan(300);
        expect((await eu.get("/api/conta/sonho")).corpo).toEqual({ sonho: "moto", indicados: 1, meta: META_DO_SONHO.moto, pct: Math.floor(100 / META_DO_SONHO.moto) });
        expect((await eu.patch("/api/conta/sonho", { sonho: "imovel" })).corpo).toEqual({ sonho: "imovel", indicados: 1, meta: META_DO_SONHO.imovel, pct: Math.floor(100 / META_DO_SONHO.imovel) });
        expect((await eu.get("/api/conta/dados")).corpo.cadastro.sonho).toBe("imovel");
    });

    it("o admin responde, mas a barra dele fica em zero", async () => {
        expect((await adm.patch("/api/conta/sonho", { sonho: "carro" })).corpo).toMatchObject({ sonho: "carro", indicados: 0, pct: 0 });
    });
});
