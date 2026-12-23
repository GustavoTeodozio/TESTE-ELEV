import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type ClienteApi, dadosPessoais, documentoTeste, gerarCpf, tokenDoLink } from "../src/scripts/cliente-inject";
import { descreverAparelho } from "../src/modulos/auth/servico";
import { hojeIso, somarMeses } from "../src/shared/tempo";
import { ADMIN, criarAppTeste } from "./apoio";

const SENHA = "senha-teste-123";
const CHROME_WIN = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const SAFARI_IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

let t: Awaited<ReturnType<typeof criarAppTeste>>;
let adm: ClienteApi;

const criarConta = async (nome: string, base9: string, email: string, perfil: "usuario" | "liberado") => {
    const c = await adm.formulario("/api/admin/contas", { ...dadosPessoais(nome, gerarCpf(base9), email), perfil: "usuario", consentimentoDeclarado: "true" }, documentoTeste());
    expect(c.status, JSON.stringify(c.corpo)).toBe(201);
    // perfil único: "liberado" = conta com a comissão liberada pelo admin (como os consultores de antes)
    if (perfil === "liberado") expect((await adm.patch(`/api/admin/contas/${c.corpo.contaId}`, { comissaoLiberada: true })).status).toBe(200);
    await t.anon.post("/api/auth/senha", { token: tokenDoLink(c.corpo.linkDefinirSenha), senha: SENHA });
    return c.corpo.contaId as string;
};
const entrarCom = (email: string, ua: string, senha = SENHA) => t.anon.com({ cabecalhos: { "user-agent": ua } }).entrar(email, senha);

beforeAll(async () => {
    t = await criarAppTeste();
    adm = await t.anon.entrar(ADMIN.email, ADMIN.senha);
});
afterAll(() => t.fechar());

describe("Configurações da conta", () => {
    it("descreve o aparelho pelo User-Agent", () => {
        expect(descreverAparelho(CHROME_WIN)).toBe("Chrome · Windows");
        expect(descreverAparelho(SAFARI_IPHONE)).toBe("Safari · iPhone");
        expect(descreverAparelho(undefined)).toBeNull();
    });

    it("mostra o perfil com CPF mascarado, Pix, notificações padrão e os aparelhos, com este aparelho primeiro", async () => {
        await criarConta("Paulo Perfil", "100200300", "paulo@teste.local", "usuario");
        const celular = await entrarCom("paulo@teste.local", SAFARI_IPHONE);
        const pc = await entrarCom("paulo@teste.local", CHROME_WIN);
        const r = await pc.get("/api/conta");
        expect(r.status).toBe(200);
        expect(r.corpo.perfil).toMatchObject({ nome: "Paulo Perfil", email: "paulo@teste.local", perfil: "usuario", celular: null });
        expect(r.corpo.perfil.cpf).toMatch(/^\d{3}\.\*\*\*\.\*\*\*-\d{2}$/);
        // sem chave Pix cadastrada até a pessoa cadastrar
        expect(r.corpo.pix).toBeNull();
        expect(r.corpo.notificacoes).toMatchObject({ creditoRendimento: true, novidades: false, porEmail: true });
        expect(r.corpo.aparelhos.map((a: { aparelho: string; atual: boolean }) => [a.aparelho, a.atual])).toEqual([
            ["Chrome · Windows", true],
            ["Safari · iPhone", false],
        ]);
        expect((await celular.get("/api/conta")).corpo.aparelhos[0]).toMatchObject({ aparelho: "Safari · iPhone", atual: true });
    });

    it("salva e-mail, celular e endereço; não aceita e-mail de outra conta nem campos inválidos; nome e CPF não mudam", async () => {
        await criarConta("Olga Outra", "400500600", "olga@teste.local", "usuario");
        const c = await t.anon.entrar("paulo@teste.local", SENHA);
        const base = { email: "paulo.novo@teste.local", celular: "(11) 98888-7777", cep: "07000-000", logradouro: "Rua Nova", numero: "10", bairro: "Centro", cidade: "Guarulhos", uf: "sp" };
        const ok = await c.patch("/api/conta/perfil", { ...base, nome: "Outro Nome", cpf: "00000000000" });
        expect(ok.status, JSON.stringify(ok.corpo)).toBe(200);
        expect(ok.corpo).toMatchObject({ nome: "Paulo Perfil", email: "paulo.novo@teste.local", celular: "11988887777", cep: "07000000", uf: "SP", cidade: "Guarulhos" });
        const dup = await c.patch("/api/conta/perfil", { ...base, email: "olga@teste.local" });
        expect(dup.status).toBe(422);
        expect(dup.corpo.erro.campos.email).toMatch(/outra conta/);
        const ruim = await c.patch("/api/conta/perfil", { ...base, celular: "123", cep: "1", uf: "XX" });
        expect(Object.keys(ruim.corpo.erro.campos).sort()).toEqual(["celular", "cep", "uf"]);
        // o login passa a ser pelo e-mail novo
        await expect(t.anon.entrar("paulo.novo@teste.local", SENHA)).resolves.toBeTruthy();
    });

    it("troca a senha conferindo a atual; os outros aparelhos saem e este continua", async () => {
        await criarConta("Sérgio Senha", "700800900", "sergio@teste.local", "liberado");
        const outro = await entrarCom("sergio@teste.local", SAFARI_IPHONE);
        const este = await entrarCom("sergio@teste.local", CHROME_WIN);
        const errada = await este.post("/api/conta/senha", { senhaAtual: "nao-e-essa-1", novaSenha: "novaSenha2026" });
        expect(errada.status).toBe(422);
        expect(errada.corpo.erro.campos.senhaAtual).toMatch(/incorreta/);
        const fraca = await este.post("/api/conta/senha", { senhaAtual: SENHA, novaSenha: "somenteletras" });
        expect(fraca.corpo.erro.campos.novaSenha).toMatch(/letra e um número/);
        const ok = await este.post("/api/conta/senha", { senhaAtual: SENHA, novaSenha: "novaSenha2026" });
        expect(ok.status, JSON.stringify(ok.corpo)).toBe(200);
        expect(ok.corpo.aparelhosDesconectados).toBe(1);
        expect((await este.get("/api/conta")).status).toBe(200);
        expect((await outro.get("/api/conta")).status).toBe(401);
        await expect(t.anon.entrar("sergio@teste.local", SENHA)).rejects.toThrow();
        await expect(t.anon.entrar("sergio@teste.local", "novaSenha2026")).resolves.toBeTruthy();
    });

    it("desconecta outro aparelho, mas não o próprio nem o de outra conta", async () => {
        const outro = await entrarCom("sergio@teste.local", SAFARI_IPHONE, "novaSenha2026");
        const este = await entrarCom("sergio@teste.local", CHROME_WIN, "novaSenha2026");
        const lista = (await este.get("/api/conta")).corpo.aparelhos as { id: string; atual: boolean; aparelho: string }[];
        const atual = lista.find((a) => a.atual)!;
        const iphone = lista.find((a) => !a.atual && a.aparelho === "Safari · iPhone")!;
        expect((await este.post(`/api/conta/aparelhos/${atual.id}/desconectar`)).status).toBe(422);
        const paulo = await t.anon.entrar("paulo.novo@teste.local", SENHA);
        expect((await paulo.post(`/api/conta/aparelhos/${iphone.id}/desconectar`)).status).toBe(404);
        expect((await este.post(`/api/conta/aparelhos/${iphone.id}/desconectar`)).status).toBe(200);
        expect((await outro.get("/api/conta")).status).toBe(401);
    });

    it("cadastra a chave Pix com a senha, conferindo o formato de cada tipo; o saque passa a mostrá-la", async () => {
        const c = await t.anon.entrar("paulo.novo@teste.local", SENHA);
        expect((await c.patch("/api/conta/pix", { tipo: "email", chave: "paulo@banco.com", senha: "errada-123" })).status).toBe(422);
        expect((await c.patch("/api/conta/pix", { tipo: "telefone", chave: "11912345678", senha: SENHA })).status).toBe(422);
        const invalidas: [string, string][] = [
            ["cpf", "111.111.111-11"],
            ["cpf", "123.456.789-00"],
            ["cnpj", "11.222.333/0001-00"],
            ["email", "sem-arroba"],
            ["celular", "1234"],
            ["celular", "(11) 3123-4567"],
            ["aleatoria", "nao-e-uma-chave"],
        ];
        for (const [tipo, chave] of invalidas) {
            const r = await c.patch("/api/conta/pix", { tipo, chave, senha: SENHA });
            expect(r.status, `${tipo} ${chave}`).toBe(422);
            expect(r.corpo.erro.campos.chave, `${tipo} ${chave}`).toBeTruthy();
        }
        const validas: [string, string, string][] = [
            ["cpf", gerarCpf("529982247"), "cpf"],
            ["cnpj", "11.222.333/0001-81", "cnpj"],
            ["email", " Paulo@Banco.com ", "email"],
            ["celular", "(11) 91234-5678", "celular"],
            ["aleatoria", "123E4567-E89B-12D3-A456-426614174000", "aleatoria"],
        ];
        for (const [tipo, chave] of validas) {
            const r = await c.patch("/api/conta/pix", { tipo, chave, senha: SENHA });
            expect(r.status, `${tipo} ${chave} ${JSON.stringify(r.corpo)}`).toBe(200);
            expect(r.corpo.tipo).toBe(tipo);
        }
        expect((await c.get("/api/conta")).corpo.pix).toEqual({ tipo: "aleatoria", mascara: "123e4567-****-****-****-4000" });
        expect((await c.get("/api/saques")).corpo.chavePix).toEqual({ tipo: "aleatoria", mascara: "123e4567-****-****-****-4000" });
        const cel = await c.patch("/api/conta/pix", { tipo: "celular", chave: "+55 11 91234-5678", senha: SENHA });
        expect(cel.corpo).toEqual({ tipo: "celular", mascara: "(11) *****-5678" });
        const salvo = await t.db.selectFrom("usuarios").select(["chave_pix_tipo", "chave_pix"]).where("email", "=", "paulo.novo@teste.local").executeTakeFirstOrThrow();
        expect(salvo).toEqual({ chave_pix_tipo: "celular", chave_pix: "+5511912345678" });
    });

    it("guarda as preferências de notificação", async () => {
        const c = await t.anon.entrar("paulo.novo@teste.local", SENHA);
        const prefs = { creditoRendimento: false, saquePago: true, vencimentoContrato: true, novoIndicado: false, novidades: true, porEmail: true, porWhatsapp: false };
        expect((await c.patch("/api/conta/notificacoes", prefs)).corpo).toEqual(prefs);
        expect((await c.patch("/api/conta/notificacoes", { ...prefs, novidades: "sim" })).status).toBe(422);
        expect((await c.get("/api/conta")).corpo.notificacoes).toEqual(prefs);
    });

    it("baixa uma cópia dos próprios dados, sem a senha", async () => {
        const c = await t.anon.entrar("paulo.novo@teste.local", SENHA);
        const r = await c.get("/api/conta/dados");
        expect(r.status).toBe(200);
        expect(r.cabecalhos["content-disposition"]).toMatch(/attachment; filename="meus-dados-elev-/);
        expect(r.corpo.cadastro).toMatchObject({ nome: "Paulo Perfil", email: "paulo.novo@teste.local" });
        expect(r.corpo.consentimento.origem).toBe("declarado_admin");
        expect(JSON.stringify(r.corpo)).not.toMatch(/senha|hash/i);
    });

    it("encerramento: recusado com contrato ativo; sem contrato, fica pendente e não duplica; admin não pede", async () => {
        const id = await criarConta("Ester Encerra", "111222333", "ester@teste.local", "usuario");
        const ester = await t.anon.entrar("ester@teste.local", SENHA);
        expect((await adm.post("/api/aportes", { investidorId: id, valorCentavos: 1_000_00, dataAporte: somarMeses(hojeIso(), -1) })).status).toBe(201);
        const ativo = await ester.post("/api/conta/encerramento");
        expect(ativo.status).toBe(409);
        expect(ativo.corpo.erro.codigo).toBe("contratos_ativos");

        const paulo = await t.anon.entrar("paulo.novo@teste.local", SENHA);
        const r = await paulo.post("/api/conta/encerramento");
        expect(r.status, JSON.stringify(r.corpo)).toBe(201);
        expect((await paulo.post("/api/conta/encerramento")).status).toBe(409);
        expect((await paulo.get("/api/conta")).corpo.pedidosPendentes).toEqual([expect.objectContaining({ tipo: "encerramento" })]);
        expect((await paulo.post("/api/conta/revogacao")).status).toBe(201);
        expect((await adm.post("/api/conta/encerramento")).status).toBe(403);
    });

    it("o administrador salva o e-mail sem endereço (o inicial não tem)", async () => {
        const r = await adm.patch("/api/conta/perfil", { email: ADMIN.email, celular: "", cep: "", logradouro: "", numero: "", bairro: "", cidade: "", uf: "" });
        expect(r.status, JSON.stringify(r.corpo)).toBe(200);
        expect(r.corpo).toMatchObject({ email: ADMIN.email, cep: null, uf: null });
        expect((await adm.get("/api/conta")).corpo.pix).toBeNull();
    });

    it("tudo exige login", async () => {
        for (const url of ["/api/conta", "/api/conta/dados"]) expect((await t.anon.get(url)).status).toBe(401);
        expect((await t.anon.post("/api/conta/senha", {})).status).toBe(401);
    });
});
