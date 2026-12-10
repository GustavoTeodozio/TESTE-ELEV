import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type ClienteApi, dadosPessoais, documentoTeste, gerarCpf } from "../src/scripts/cliente-inject";
import { ADMIN, criarAppTeste } from "./apoio";

let t: Awaited<ReturnType<typeof criarAppTeste>>;
let adm: ClienteApi;

beforeAll(async () => {
    t = await criarAppTeste();
    adm = await t.anon.entrar(ADMIN.email, ADMIN.senha);
});
afterAll(() => t.fechar());

describe("Novo administrador (só nome, e-mail e senha)", () => {
    it("o administrador cria outro com a senha que escolheu, e ele já entra", async () => {
        const r = await adm.post("/api/admin/administradores", { nome: "Ana Admin", email: "Ana.Admin@Teste.local", senha: "senha-da-ana-123" });
        expect(r.status, JSON.stringify(r.corpo)).toBe(201);

        const ana = await t.anon.entrar("ana.admin@teste.local", "senha-da-ana-123");
        const eu = await ana.get("/api/auth/eu");
        expect(eu.corpo.usuario).toMatchObject({ nome: "Ana Admin", email: "ana.admin@teste.local", perfil: "admin" });
        expect((await ana.get("/api/admin/contas")).status).toBe(200);

        const conta = (await adm.get("/api/admin/contas")).corpo.itens.find((c: any) => c.email === "ana.admin@teste.local");
        expect(conta).toMatchObject({ perfil: "admin", cpf: null, indicadorId: null });
    });

    it("valida nome, e-mail e senha (mínimo 10 caracteres)", async () => {
        const r = await adm.post("/api/admin/administradores", { nome: "Ana", email: "nao-e-email", senha: "curta" });
        expect(r.status).toBe(422);
        expect(Object.keys(r.corpo.erro.campos).sort()).toEqual(["email", "nome", "senha"]);
    });

    it("não repete e-mail de outra conta", async () => {
        const c = await adm.formulario("/api/admin/contas", { ...dadosPessoais("Iris Consultora", gerarCpf("123123123"), "iris@teste.local"), perfil: "consultor" }, documentoTeste());
        expect(c.status).toBe(201);
        const r = await adm.post("/api/admin/administradores", { nome: "Iris Outra", email: "iris@teste.local", senha: "senha-segura-123" });
        expect(r.status).toBe(409);
    });

    it("só administrador pode criar administrador", async () => {
        expect((await t.anon.post("/api/admin/administradores", { nome: "Zé Ninguém", email: "ze@teste.local", senha: "senha-segura-123" })).status).toBe(401);
    });
});
