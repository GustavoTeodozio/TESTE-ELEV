import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type ClienteApi, dadosPessoais, documentoTeste, gerarCpf, tokenDoLink } from "../src/scripts/cliente-inject";
import { ADMIN, criarAppTeste } from "./apoio";

const SENHA = "senha-teste-123";
let t: Awaited<ReturnType<typeof criarAppTeste>>;
let adm: ClienteApi;
let link: string; // link geral de investidor
let linkConsultor: string;
let consultorId: string;
let consultor: ClienteApi;

const codigo = (l: string) => l.split("/convite/")[1]!;
const cadastrar = async (l: string, nome: string, base9: string, email: string, extra: Record<string, string> = {}) => {
    const r = await t.anon.formulario(`/api/convites/${codigo(l)}/cadastro`, { ...dadosPessoais(nome, gerarCpf(base9), email), ...extra }, documentoTeste());
    expect(r.status, JSON.stringify(r.corpo)).toBe(201);
    return (await adm.get("/api/admin/solicitacoes")).corpo.itens.find((s: any) => s.email === email);
};

beforeAll(async () => {
    t = await criarAppTeste();
    adm = await t.anon.entrar(ADMIN.email, ADMIN.senha);
    const c = await adm.formulario("/api/admin/contas", { ...dadosPessoais("Carlos Consultor", gerarCpf("606707808"), "carlos@teste.local"), perfil: "consultor" }, documentoTeste());
    consultorId = c.corpo.contaId;
    await t.anon.post("/api/auth/senha", { token: tokenDoLink(c.corpo.linkDefinirSenha), senha: SENHA });
    consultor = await t.anon.entrar("carlos@teste.local", SENHA);
});
afterAll(() => t.fechar());

describe("Link geral da ELEV", () => {
    it("só o administrador vê os dois links gerais (consultor e investidor); valem 90 dias", async () => {
        const r = await adm.get("/api/admin/links-gerais");
        expect(r.status).toBe(200);
        link = r.corpo.investidor.link;
        linkConsultor = r.corpo.consultor.link;
        expect(link).toMatch(/\/convite\/\w{12}$/);
        expect(linkConsultor).toMatch(/\/convite\/\w{12}$/);
        expect(linkConsultor).not.toBe(link);
        for (const tipo of ["consultor", "investidor"]) {
            const dias = (Date.parse(r.corpo[tipo].validade) - Date.now()) / 86_400_000;
            expect(dias).toBeGreaterThan(89.9);
        }
        expect((await adm.get("/api/admin/links-gerais")).corpo).toEqual(r.corpo); // estáveis
        expect((await consultor.get("/api/admin/links-gerais")).status).toBe(403);
        expect((await t.anon.get("/api/admin/links-gerais")).status).toBe(401);
    });

    it("página pública de cada link geral se apresenta como ELEV, com o tipo do link", async () => {
        expect((await t.anon.get(`/api/convites/${codigo(link)}`)).corpo).toMatchObject({ tipo: "investidor", linkGeral: true, convidadoPor: "ELEV Investing" });
        expect((await t.anon.get(`/api/convites/${codigo(linkConsultor)}`)).corpo).toMatchObject({ tipo: "consultor", linkGeral: true });
    });

    it("cadastro pelo link geral fica pendente sem indicador, com o perfil do link (campos extras são ignorados)", async () => {
        const sol = await cadastrar(linkConsultor, "Gabi Geral", "707808909", "gabi@teste.local");
        expect(sol).toMatchObject({ status: "pendente", origem: "link_geral", perfilSolicitado: "consultor", indicadorId: null, indicadorNome: null });
        const inv = await cadastrar(link, "Hugo Geral", "808909101", "hugo@teste.local", { interesse: "consultor", perfil: "admin" });
        expect(inv.perfilSolicitado).toBe("usuario");
    });

    it("na aprovação o admin escolhe o consultor indicador; aprovar de novo mantém conta e vínculo", async () => {
        const sol = (await adm.get("/api/admin/solicitacoes")).corpo.itens.find((s: any) => s.email === "hugo@teste.local");
        const r = await adm.post(`/api/admin/solicitacoes/${sol.id}/aprovar`, { perfil: "usuario", indicadorId: consultorId });
        expect(r.status, JSON.stringify(r.corpo)).toBe(200);
        expect(r.corpo.conta).toMatchObject({ indicadorId: consultorId, indicadorNome: "Carlos Consultor" });
        const de_novo = await adm.post(`/api/admin/solicitacoes/${sol.id}/aprovar`, {});
        expect(de_novo.corpo).toMatchObject({ jaAprovada: true, conta: { id: r.corpo.conta.id, indicadorId: consultorId } });
        // a solicitação passa a registrar o indicador escolhido
        const todas = (await adm.get("/api/admin/solicitacoes?status=todas")).corpo.itens;
        expect(todas.find((s: any) => s.id === sol.id).indicadorNome).toBe("Carlos Consultor");
    });

    it("também pode aprovar sem indicador (consultor no topo da rede)", async () => {
        const sol = (await adm.get("/api/admin/solicitacoes")).corpo.itens.find((s: any) => s.email === "gabi@teste.local");
        const r = await adm.post(`/api/admin/solicitacoes/${sol.id}/aprovar`, { perfil: "consultor" });
        expect(r.status).toBe(200);
        expect(r.corpo.conta.indicadorId).toBeNull();
        expect(r.corpo.linkDefinirSenha).toMatch(/definir-senha/);
    });

    it("indicador inválido é recusado (precisa ser consultor ativo)", async () => {
        const sol = await cadastrar(link, "Jane Geral", "101202303", "jane@teste.local");
        const adminId = (await adm.get("/api/auth/eu")).corpo.usuario.id;
        const r = await adm.post(`/api/admin/solicitacoes/${sol.id}/aprovar`, { indicadorId: adminId });
        expect(r.status).toBe(422);
        expect(r.corpo.erro.campos.indicadorId).toMatch(/consultor/);
    });

    it("cadastro por link de consultor: o indicador não pode ser trocado na aprovação", async () => {
        const links = (await consultor.get("/api/equipe/links")).corpo;
        const sol = await cadastrar(links.indicarInvestidor, "Kiko Convite", "202303404", "kiko@teste.local", { interesse: "consultor" });
        expect(sol).toMatchObject({ origem: "convite", indicadorId: consultorId, perfilSolicitado: "usuario" }); // interesse ignorado
        const gabiId = (await adm.get("/api/admin/contas")).corpo.itens.find((c: any) => c.email === "gabi@teste.local").id;
        const r = await adm.post(`/api/admin/solicitacoes/${sol.id}/aprovar`, { indicadorId: gabiId });
        expect(r.status).toBe(422);
        expect((await adm.post(`/api/admin/solicitacoes/${sol.id}/aprovar`, {})).status).toBe(200);
    });

    it("gerar um link geral novo invalida só o anterior daquele tipo", async () => {
        const novo = await adm.post("/api/admin/links-gerais/investidor/renovar");
        expect(novo.corpo.link).not.toBe(link);
        expect((await t.anon.get(`/api/convites/${codigo(link)}`)).status).toBe(404);
        expect((await t.anon.get(`/api/convites/${codigo(novo.corpo.link)}`)).status).toBe(200);
        expect((await t.anon.get(`/api/convites/${codigo(linkConsultor)}`)).status).toBe(200); // o de consultor não muda
        expect((await adm.get("/api/admin/links-gerais")).corpo.investidor.link).toBe(novo.corpo.link);
        expect((await adm.post("/api/admin/links-gerais/admin/renovar")).status).toBe(404);
        expect((await consultor.post("/api/admin/links-gerais/consultor/renovar")).status).toBe(403);
    });
});
