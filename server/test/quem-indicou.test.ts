import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type ClienteApi, dadosPessoais, documentoTeste, gerarCpf, tokenDoLink } from "../src/scripts/cliente-inject";
import { ADMIN, criarAppTeste } from "./apoio";

/** "Quem te indicou?" no cadastro pelo link geral: só orienta o admin, nunca liga a conta sozinho. */
let t: Awaited<ReturnType<typeof criarAppTeste>>;
let adm: ClienteApi;
let geral: string;
let linkPessoa: string;
let idPessoa: string;

const cadastrar = async (codigoLink: string, nome: string, base9: string, email: string, extras: Record<string, string> = {}) =>
    t.anon.formulario(`/api/convites/${codigoLink.split("/convite/")[1]}/cadastro`, { ...dadosPessoais(nome, gerarCpf(base9), email), ...extras }, documentoTeste());

const solicitacaoDe = async (email: string) => (await adm.get("/api/admin/solicitacoes")).corpo.itens.find((s: any) => s.email === email);

beforeAll(async () => {
    t = await criarAppTeste();
    adm = await t.anon.entrar(ADMIN.email, ADMIN.senha);
    geral = (await adm.get("/api/admin/links-gerais")).corpo.unico.link;
    // uma pessoa da rede, com o próprio link de indicação
    const c = await adm.formulario("/api/admin/contas", { ...dadosPessoais("Paula Pereira", gerarCpf("616717818"), "paula@teste.local"), perfil: "usuario" }, documentoTeste());
    idPessoa = c.corpo.contaId;
    await t.anon.post("/api/auth/senha", { token: tokenDoLink(c.corpo.linkDefinirSenha), senha: "senha-paula-123" });
    linkPessoa = (await (await t.anon.entrar("paula@teste.local", "senha-paula-123")).get("/api/equipe/links")).corpo.link;
});
afterAll(() => t.fechar());

describe("Quem te indicou? (link geral)", () => {
    it("guarda o que a pessoa escreveu, sem ligar a conta a ninguém", async () => {
        const r = await cadastrar(geral, "Joana Geral", "626737848", "joana@teste.local", { quemIndicou: "  Paula Pereira  " });
        expect(r.status, JSON.stringify(r.corpo)).toBe(201);
        const sol = await solicitacaoDe("joana@teste.local");
        expect(sol).toMatchObject({ origem: "link_geral", quemIndicou: "Paula Pereira", indicadorId: null });
    });

    it("é opcional: em branco fica vazio", async () => {
        expect((await cadastrar(geral, "Rita Branco", "636747858", "rita@teste.local", { quemIndicou: "   " })).status).toBe(201);
        expect((await solicitacaoDe("rita@teste.local")).quemIndicou).toBeNull();
        expect((await cadastrar(geral, "Davi Sem", "646757868", "davi@teste.local")).status).toBe(201);
        expect((await solicitacaoDe("davi@teste.local")).quemIndicou).toBeNull();
    });

    it("recusa texto longo demais, com o erro no campo", async () => {
        const r = await cadastrar(geral, "Lia Longa", "656767878", "lialonga@teste.local", { quemIndicou: "x".repeat(121) });
        expect(r.status).toBe(422);
        expect(r.corpo.erro.campos.quemIndicou).toMatch(/120/);
    });

    it("no link de uma pessoa o campo é ignorado: o indicador vem do link", async () => {
        const r = await cadastrar(linkPessoa, "Caio Link", "666777888", "caio@teste.local", { quemIndicou: "Outra Pessoa" });
        expect(r.status).toBe(201);
        expect(await solicitacaoDe("caio@teste.local")).toMatchObject({ origem: "convite", quemIndicou: null, indicadorId: idPessoa });
    });

    it("o admin aprova escolhendo a pessoa que foi citada, e a conta entra na rede dela", async () => {
        const sol = await solicitacaoDe("joana@teste.local");
        const ap = await adm.post(`/api/admin/solicitacoes/${sol.id}/aprovar`, { indicadorId: idPessoa });
        expect(ap.status, JSON.stringify(ap.corpo)).toBe(200);
        expect(ap.corpo.conta).toMatchObject({ indicadorId: idPessoa, indicadorNome: "Paula Pereira" });
    });
});
