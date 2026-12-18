import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type ClienteApi, dadosPessoais, documentoTeste, gerarCpf, tokenDoLink } from "../src/scripts/cliente-inject";
import { ADMIN, criarAppTeste } from "./apoio";

const SENHA = "senha-teste-123";
let t: Awaited<ReturnType<typeof criarAppTeste>>;
let adm: ClienteApi;
let link: string; // link geral da ELEV
let consultorId: string;
let consultor: ClienteApi;
let adminId: string;

const codigo = (l: string) => l.split("/convite/")[1]!;
const cadastrar = async (l: string, nome: string, base9: string, email: string, extra: Record<string, string> = {}) => {
    const r = await t.anon.formulario(`/api/convites/${codigo(l)}/cadastro`, { ...dadosPessoais(nome, gerarCpf(base9), email), ...extra }, documentoTeste());
    expect(r.status, JSON.stringify(r.corpo)).toBe(201);
    return (await adm.get("/api/admin/solicitacoes")).corpo.itens.find((s: any) => s.email === email);
};

beforeAll(async () => {
    t = await criarAppTeste();
    adm = await t.anon.entrar(ADMIN.email, ADMIN.senha);
    adminId = (await adm.get("/api/auth/eu")).corpo.usuario.id;
    const c = await adm.formulario("/api/admin/contas", { ...dadosPessoais("Carlos Consultor", gerarCpf("606707808"), "carlos@teste.local"), perfil: "usuario" }, documentoTeste());
    consultorId = c.corpo.contaId;
    await t.anon.post("/api/auth/senha", { token: tokenDoLink(c.corpo.linkDefinirSenha), senha: SENHA });
    consultor = await t.anon.entrar("carlos@teste.local", SENHA);
});
afterAll(() => t.fechar());

describe("Perfil único: o cadastro não pergunta mais \"investir ou ser consultor\"", () => {
    it("cada conta tem um link só; o vínculo vem do link e a escolha enviada é ignorada", async () => {
        const links = (await consultor.get("/api/equipe/links")).corpo;
        expect(links.link).toMatch(/\/convite\/\w{10}$/);
        expect(Date.parse(links.validadeLink)).toBeGreaterThan(Date.now());
        expect((await t.anon.get(`/api/convites/${codigo(links.link)}`)).corpo).toEqual({ linkGeral: false, convidadoPor: "Carlos Consultor", avisoPrivacidadeVersao: expect.any(String) });
        // um formulário antigo que ainda mande a escolha não muda nada
        const quer = await cadastrar(links.link, "Quim Consultor", "515626737", "quim@teste.local", { perfilDesejado: "consultor" });
        expect(quer).toMatchObject({ perfilSolicitado: "usuario", indicadorId: consultorId, origem: "convite" });
        const r = await t.anon.formulario(`/api/convites/${codigo(links.link)}/cadastro`, { ...dadosPessoais("Xavier Xis", gerarCpf("535646757"), "xis@teste.local"), perfilDesejado: "admin" }, documentoTeste());
        expect(r.status).toBe(201);
        const xis = (await adm.get("/api/admin/solicitacoes")).corpo.itens.find((s: any) => s.email === "xis@teste.local");
        expect(xis.perfilSolicitado).toBe("usuario");
        // a aprovação também não aceita outro perfil: a conta nova é sempre "usuario" (Investidor)
        const ap = await adm.post(`/api/admin/solicitacoes/${quer.id}/aprovar`, { perfil: "admin" });
        expect(ap.corpo.conta).toMatchObject({ perfil: "usuario", indicadorId: consultorId });
    });

    it("gerar novo link invalida o anterior", async () => {
        const antes = (await consultor.get("/api/equipe/links")).corpo;
        const novo = (await consultor.post("/api/equipe/links/unico/renovar")).corpo;
        expect(novo.link).not.toBe(antes.link);
        expect((await t.anon.get(`/api/convites/${codigo(antes.link)}`)).status).toBe(404);
    });
});

describe("Link geral da ELEV", () => {
    it("só o administrador vê o link geral; vale 90 dias e não muda a cada consulta", async () => {
        const r = await adm.get("/api/admin/links-gerais");
        expect(r.status).toBe(200);
        expect(Object.keys(r.corpo)).toEqual(["unico"]);
        link = r.corpo.unico.link;
        expect(link).toMatch(/\/convite\/\w{12}$/);
        expect((Date.parse(r.corpo.unico.validade) - Date.now()) / 86_400_000).toBeGreaterThan(89.9);
        expect((await adm.get("/api/admin/links-gerais")).corpo).toEqual(r.corpo);
        expect((await consultor.get("/api/admin/links-gerais")).status).toBe(403);
        expect((await t.anon.get("/api/admin/links-gerais")).status).toBe(401);
    });

    it("página pública do link geral se apresenta como ELEV", async () => {
        expect((await t.anon.get(`/api/convites/${codigo(link)}`)).corpo).toMatchObject({ linkGeral: true, convidadoPor: "ELEV Investing" });
    });

    it("cadastro pelo link geral fica pendente direto com a ELEV, sem admin como indicador (campos extras são ignorados)", async () => {
        const sol = await cadastrar(link, "Gabi Geral", "707808909", "gabi@teste.local");
        expect(sol).toMatchObject({ status: "pendente", origem: "link_geral", perfilSolicitado: "usuario", indicadorId: null, indicadorNome: null });
        const inv = await cadastrar(link, "Hugo Geral", "808909101", "hugo@teste.local", { interesse: "consultor", perfil: "admin" });
        expect(inv.perfilSolicitado).toBe("usuario");
    });

    it("na aprovação o admin escolhe a pessoa indicadora; aprovar de novo mantém conta e vínculo", async () => {
        const sol = (await adm.get("/api/admin/solicitacoes")).corpo.itens.find((s: any) => s.email === "hugo@teste.local");
        const r = await adm.post(`/api/admin/solicitacoes/${sol.id}/aprovar`, { indicadorId: consultorId });
        expect(r.status, JSON.stringify(r.corpo)).toBe(200);
        expect(r.corpo.conta).toMatchObject({ indicadorId: consultorId, indicadorNome: "Carlos Consultor" });
        const de_novo = await adm.post(`/api/admin/solicitacoes/${sol.id}/aprovar`, {});
        expect(de_novo.corpo).toMatchObject({ jaAprovada: true, conta: { id: r.corpo.conta.id, indicadorId: consultorId } });
        // a solicitação passa a registrar o indicador escolhido
        const todas = (await adm.get("/api/admin/solicitacoes?status=todas")).corpo.itens;
        expect(todas.find((s: any) => s.id === sol.id).indicadorNome).toBe("Carlos Consultor");
    });

    it("conta do link geral aprovada sem escolher indicador fica direto com a ELEV: nenhum admin recebe comissão", async () => {
        const sol = await cadastrar(link, "Sergio Direto", "919293949", "sergio@teste.local");
        const r = await adm.post(`/api/admin/solicitacoes/${sol.id}/aprovar`, {});
        expect(r.status, JSON.stringify(r.corpo)).toBe(200);
        expect(r.corpo.conta).toMatchObject({ perfil: "usuario", indicadorId: null });

        const ap = await adm.post("/api/aportes", { investidorId: r.corpo.conta.id, valorCentavos: 10_000_00 });
        expect(ap.status, JSON.stringify(ap.corpo)).toBe(201);
        expect(ap.corpo.comissoes).toHaveLength(0);
    });

    it("cadastro antigo do link geral gravado com o admin como indicador também fica direto com a ELEV na aprovação", async () => {
        const sol = await cadastrar(link, "Olga Antiga", "121314151", "olga@teste.local");
        await t.db.updateTable("solicitacoes_cadastro").set({ indicador_id: adminId }).where("id", "=", sol.id).execute();
        const r = await adm.post(`/api/admin/solicitacoes/${sol.id}/aprovar`, {});
        expect(r.status, JSON.stringify(r.corpo)).toBe(200);
        expect(r.corpo.conta.indicadorId).toBeNull();
    });

    it("Nova conta sem indicador é aceita (direto ELEV); com captador, o vínculo fica gravado", async () => {
        const sem = await adm.formulario("/api/admin/contas", { ...dadosPessoais("Vera Vazia", gerarCpf("929394959"), "vera@teste.local"), perfil: "usuario" }, documentoTeste());
        expect(sem.status, JSON.stringify(sem.corpo)).toBe(201);
        const com = await adm.formulario("/api/admin/contas", { ...dadosPessoais("Vitor Vinculado", gerarCpf("939495969"), "vitor@teste.local"), perfil: "usuario", indicadorId: consultorId }, documentoTeste());
        expect(com.status).toBe(201);
        const contas = (await adm.get("/api/admin/contas")).corpo.itens;
        expect(contas.find((c: any) => c.email === "vera@teste.local").indicadorId).toBeNull();
        expect(contas.find((c: any) => c.email === "vitor@teste.local").indicadorId).toBe(consultorId);
    });

    it("conta do link geral fica no primeiro nível da rede completa, logo abaixo da ELEV; o admin não aparece", async () => {
        const sol = (await adm.get("/api/admin/solicitacoes")).corpo.itens.find((s: any) => s.email === "gabi@teste.local");
        const r = await adm.post(`/api/admin/solicitacoes/${sol.id}/aprovar`);
        expect(r.status).toBe(200);
        expect(r.corpo.conta.indicadorId).toBeNull();
        expect(r.corpo.linkDefinirSenha).toMatch(/definir-senha/);
        const rede = (await adm.get("/api/equipe")).corpo;
        expect(rede.arvore.find((n: any) => n.nome === "Gabi Geral")).toMatchObject({ nivel: 1 });
        expect(rede.arvore.find((n: any) => n.id === adminId)).toBeUndefined();
    });

    it("quem veio pelo link geral indica pelo próprio link: a comissão fica com ela, sem admin acima", async () => {
        const gabiId = (await adm.get("/api/admin/contas")).corpo.itens.find((c: any) => c.email === "gabi@teste.local").id;
        const inv = await adm.formulario("/api/admin/contas", { ...dadosPessoais("Lia Da Gabi", gerarCpf("303404505"), "lia@teste.local"), perfil: "usuario", indicadorId: gabiId }, documentoTeste());
        expect(inv.status, JSON.stringify(inv.corpo)).toBe(201);
        const ap = await adm.post("/api/aportes", { investidorId: inv.corpo.contaId, valorCentavos: 10_000_00 });
        expect(ap.corpo.comissoes.map((c: any) => [c.beneficiarioId, c.posicao])).toEqual([
            [gabiId, "captador"],
        ]);
    });

    it("indicador precisa ser uma conta existente e ativa (quem só investia também pode indicar)", async () => {
        const sol = await cadastrar(link, "Jane Geral", "101202303", "jane@teste.local");
        expect((await adm.post(`/api/admin/solicitacoes/${sol.id}/aprovar`, { indicadorId: "nao-existe" })).corpo.erro.campos.indicadorId).toMatch(/não encontrado/);
        const veraId = (await adm.get("/api/admin/contas")).corpo.itens.find((c: any) => c.email === "vera@teste.local").id;
        const r = await adm.post(`/api/admin/solicitacoes/${sol.id}/aprovar`, { indicadorId: veraId });
        expect(r.status, JSON.stringify(r.corpo)).toBe(200);
        expect(r.corpo.conta).toMatchObject({ indicadorId: veraId, indicadorNome: "Vera Vazia" });
    });

    it("cadastro pelo link de uma pessoa: o indicador não pode ser trocado na aprovação", async () => {
        const links = (await consultor.get("/api/equipe/links")).corpo;
        const sol = await cadastrar(links.link, "Kiko Convite", "202303404", "kiko@teste.local", { interesse: "consultor" });
        expect(sol).toMatchObject({ origem: "convite", indicadorId: consultorId, perfilSolicitado: "usuario" }); // interesse ignorado
        const gabiId = (await adm.get("/api/admin/contas")).corpo.itens.find((c: any) => c.email === "gabi@teste.local").id;
        const r = await adm.post(`/api/admin/solicitacoes/${sol.id}/aprovar`, { indicadorId: gabiId });
        expect(r.status).toBe(422);
        expect((await adm.post(`/api/admin/solicitacoes/${sol.id}/aprovar`, {})).status).toBe(200);
    });

    it("gerar um link geral novo invalida o anterior e o antigo de consultores", async () => {
        // um link geral antigo "de consultor", criado antes do perfil único
        await t.db
            .insertInto("convites_gerais")
            .values({ id: "geral-antigo", codigo: "GERALANTIGO1", tipo: "consultor", ativo: 1, criado_em: "2026-12-01T00:00:00.000Z", expira_em: "2099-01-01T00:00:00.000Z", renovado_em: null, criado_por: adminId })
            .execute();
        expect((await t.anon.get("/api/convites/GERALANTIGO1")).status).toBe(200); // vale até vencer
        const novo = await adm.post("/api/admin/links-gerais/unico/renovar");
        expect(novo.corpo.link).not.toBe(link);
        expect((await t.anon.get(`/api/convites/${codigo(link)}`)).status).toBe(404);
        expect((await t.anon.get("/api/convites/GERALANTIGO1")).status).toBe(404);
        expect((await t.anon.get(`/api/convites/${codigo(novo.corpo.link)}`)).status).toBe(200);
        expect((await adm.get("/api/admin/links-gerais")).corpo.unico.link).toBe(novo.corpo.link);
        expect((await adm.post("/api/admin/links-gerais/admin/renovar")).status).toBe(404);
        expect((await consultor.post("/api/admin/links-gerais/unico/renovar")).status).toBe(403);
    });

    it("admin como indicador aparece como ELEV: nas contas, nas solicitações, como executivo e na árvore (logo abaixo da ELEV)", async () => {
        // conta antiga do link geral, ainda ligada ao admin
        const c = await adm.formulario("/api/admin/contas", { ...dadosPessoais("Rita Antiga", gerarCpf("141516171"), "rita@teste.local"), perfil: "usuario" }, documentoTeste());
        await t.db.updateTable("usuarios").set({ indicador_id: adminId }).where("id", "=", c.corpo.contaId).execute();
        const rita = (await adm.get("/api/admin/contas")).corpo.itens.find((x: any) => x.email === "rita@teste.local");
        expect(rita).toMatchObject({ indicadorId: adminId, indicadorNome: "ELEV" });

        const ap = await adm.post("/api/aportes", { investidorId: c.corpo.contaId, valorCentavos: 10_000_00 });
        expect(ap.status, JSON.stringify(ap.corpo)).toBe(201);
        expect(ap.corpo.comissoes.map((x: any) => x.beneficiarioNome)).toEqual(["ELEV"]);

        const rede = (await adm.get("/api/equipe")).corpo;
        expect(rede.arvore.find((n: any) => n.nome === "Rita Antiga")).toMatchObject({ nivel: 1 });
        expect(JSON.stringify(rede.arvore)).not.toContain(adminId);
    });

    it("o admin altera o nome da conta; a mudança fica na auditoria", async () => {
        const vera = (await adm.get("/api/admin/contas")).corpo.itens.find((x: any) => x.email === "vera@teste.local");
        const r = await adm.patch(`/api/admin/contas/${vera.id}`, { nome: "Vera Nome Novo" });
        expect(r.status, JSON.stringify(r.corpo)).toBeLessThan(300);
        expect((await adm.get("/api/admin/contas")).corpo.itens.find((x: any) => x.id === vera.id).nome).toBe("Vera Nome Novo");
        const aud = await t.db.selectFrom("auditoria").select("detalhes").where("acao", "=", "conta.atualizada").where("alvo_id", "=", vera.id).execute();
        expect(aud.map((a) => String(a.detalhes)).join()).toContain("Vera Nome Novo");
        expect((await adm.patch(`/api/admin/contas/${vera.id}`, { nome: "A" })).status).toBe(422);
        expect((await consultor.patch(`/api/admin/contas/${vera.id}`, { nome: "Outro" })).status).toBe(403);
    });
});
