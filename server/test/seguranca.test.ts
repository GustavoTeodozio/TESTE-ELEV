import { readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:net";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Clamd } from "../src/armazenamento/antivirus";
import { construirApp } from "../src/app";
import { ClienteApi, dadosPessoais, documentoTeste, gerarCpf, PNG_TESTE, tokenDoLink } from "../src/scripts/cliente-inject";
import { ADMIN, criarAppTeste } from "./apoio";

type App = Awaited<ReturnType<typeof criarAppTeste>>;
const SENHA = "senha-consultor-1";
const codigo = (link: string) => link.split("/convite/")[1]!;

let sequencia = 100;
/** Cria uma conta ativa (via admin) e devolve o cliente logado e o link de indicação dela. */
const novoConsultor = async (t: App, email = `c${sequencia}@teste.local`) => {
    const adm = await t.anon.entrar(ADMIN.email, ADMIN.senha);
    const r = await adm.formulario("/api/admin/contas", { ...dadosPessoais("Consultor Teste", gerarCpf(String(500_000_000 + ++sequencia)), email), perfil: "usuario" }, documentoTeste());
    expect(r.status, JSON.stringify(r.corpo)).toBe(201);
    await t.anon.post("/api/auth/senha", { token: tokenDoLink(r.corpo.linkDefinirSenha), senha: SENHA });
    const cliente = await t.anon.entrar(email, SENHA);
    const links = (await cliente.get("/api/equipe/links")).corpo;
    return { adm, cliente, links, contaId: r.corpo.contaId as string };
};
const enviar = (cliente: ClienteApi, link: string, base9: string, email: string, arquivo = documentoTeste()) =>
    cliente.formulario(`/api/convites/${codigo(link)}/cadastro`, dadosPessoais("Pessoa Teste", gerarCpf(base9), email), arquivo);

describe("Limite de cadastros por convite (guardado no banco)", () => {
    let t: App;
    beforeAll(async () => {
        t = await criarAppTeste({ env: { LIMITE_CADASTROS_IP_DIA: "2", LIMITE_CADASTROS_CONVITE_DIA: "3", LIMITE_CADASTRO_TENTATIVAS_IP_HORA: "6" } });
    });
    afterAll(() => t.fechar());

    it("o mesmo IP grava no máximo 2 cadastros por dia; outro IP continua podendo", async () => {
        const { links } = await novoConsultor(t);
        const ip1 = t.anon.com({ ip: "10.0.0.1" });
        expect((await enviar(ip1, links.link, "300000001", "p1@teste.local")).status).toBe(201);
        expect((await enviar(ip1, links.link, "300000002", "p2@teste.local")).status).toBe(201);
        const terceiro = await enviar(ip1, links.link, "300000003", "p3@teste.local");
        expect(terceiro.status).toBe(429);
        expect(terceiro.corpo.erro.codigo).toBe("muitas_tentativas");
        const ip2 = t.anon.com({ ip: "10.0.0.2" });
        expect((await enviar(ip2, links.link, "300000004", "p4@teste.local")).status).toBe(201);
        // só 3 documentos gravados para esse link (o recusado não ocupou disco)
        const docs = await t.db.selectFrom("solicitacoes_cadastro").select("id").where("email", "like", "p%@teste.local").execute();
        expect(docs.length).toBe(3);
    });

    it("cada link aceita no máximo 3 cadastros por dia, mesmo vindo de IPs diferentes", async () => {
        const { links } = await novoConsultor(t);
        for (let i = 0; i < 3; i++) {
            expect((await enviar(t.anon.com({ ip: `10.1.0.${i}` }), links.link, `31000000${i}`, `l${i}@teste.local`)).status).toBe(201);
        }
        expect((await enviar(t.anon.com({ ip: "10.1.0.9" }), links.link, "310000009", "l9@teste.local")).status).toBe(429);
    });

    it("tentativas com erro também contam (6 por hora por IP), antes de ler o arquivo", async () => {
        const { links } = await novoConsultor(t);
        const ip = t.anon.com({ ip: "10.2.0.1" });
        for (let i = 0; i < 6; i++) expect((await ip.formulario(`/api/convites/${codigo(links.link)}/cadastro`, { nome: "x" })).status).toBe(422);
        expect((await ip.formulario(`/api/convites/${codigo(links.link)}/cadastro`, { nome: "x" })).status).toBe(429);
    });

    it("X-Forwarded-For forjado não burla o limite (sem proxy configurado, o cabeçalho é ignorado)", async () => {
        const { links } = await novoConsultor(t);
        const base = { ip: "10.3.0.1" };
        for (let i = 0; i < 6; i++) await t.anon.com({ ...base, cabecalhos: { "x-forwarded-for": `1.2.3.${i}` } }).formulario(`/api/convites/${codigo(links.link)}/cadastro`, {});
        const r = await t.anon.com({ ...base, cabecalhos: { "x-forwarded-for": "9.9.9.9" } }).formulario(`/api/convites/${codigo(links.link)}/cadastro`, {});
        expect(r.status).toBe(429);
    });
});

describe("Limite de login no banco (vale para várias instâncias)", () => {
    let t: App;
    beforeAll(async () => {
        t = await criarAppTeste({ env: { LIMITE_LOGIN_FALHAS: "3", LIMITE_LOGIN_FALHAS_IP: "5" } });
    });
    afterAll(() => t.fechar());

    it("3 senhas erradas bloqueiam também numa segunda instância da API, mesmo com a senha certa", async () => {
        const instancia2 = new ClienteApi(await construirApp({ db: t.db, armazenamento: null as never, antivirus: null as never, config: t.config }));
        const ip = { ip: "10.9.0.1" };
        for (let i = 0; i < 3; i++) expect((await t.anon.com(ip).post("/api/auth/login", { email: ADMIN.email, senha: "errada" })).status).toBe(401);
        const r = await instancia2.com(ip).post("/api/auth/login", { email: ADMIN.email, senha: ADMIN.senha });
        expect(r.status).toBe(429);
        // outro IP não é afetado
        expect((await t.anon.com({ ip: "10.9.0.2" }).post("/api/auth/login", { email: ADMIN.email, senha: ADMIN.senha })).status).toBe(200);
        // e o banco não guarda e-mail nem IP legíveis
        const chaves = await t.db.selectFrom("limites_tentativas").select("chave").execute();
        expect(chaves.every((c) => /^[0-9a-f]{64}$/.test(c.chave))).toBe(true);
    });

    it("muitas contas diferentes a partir do mesmo IP também bloqueiam (5 falhas por IP)", async () => {
        const ip = t.anon.com({ ip: "10.9.0.3" });
        for (let i = 0; i < 5; i++) await ip.post("/api/auth/login", { email: `alvo${i}@teste.local`, senha: "x" });
        expect((await ip.post("/api/auth/login", { email: ADMIN.email, senha: ADMIN.senha })).status).toBe(429);
    });
});

describe("Cabeçalhos de segurança, CORS e origem", () => {
    let t: App;
    beforeAll(async () => {
        t = await criarAppTeste();
    });
    afterAll(() => t.fechar());

    it("respostas saem com CSP fechada, nosniff, sem referrer e sem permitir iframe", async () => {
        const r = await t.anon.get("/api/status");
        expect(r.cabecalhos["content-security-policy"]).toContain("default-src 'none'");
        expect(r.cabecalhos["content-security-policy"]).toContain("frame-ancestors 'none'");
        expect(r.cabecalhos["x-content-type-options"]).toBe("nosniff");
        expect(r.cabecalhos["referrer-policy"]).toBe("no-referrer");
        expect(r.cabecalhos["cross-origin-resource-policy"]).toBe("same-origin");
        expect(r.cabecalhos["x-powered-by"]).toBeUndefined();
    });

    it("CORS: só o frontend (APP_URL) recebe permissão, com cookies", async () => {
        const preflight = async (origem: string) =>
            t.app.inject({ method: "OPTIONS", url: "/api/auth/login", headers: { origin: origem, "access-control-request-method": "POST" } });
        const ok = await preflight("http://app.teste");
        expect(ok.headers["access-control-allow-origin"]).toBe("http://app.teste");
        expect(ok.headers["access-control-allow-credentials"]).toBe("true");
        const ruim = await preflight("https://site-malicioso.example");
        expect(ruim.headers["access-control-allow-origin"]).toBeUndefined();
    });

    it("pedido que altera dados vindo de outra origem é recusado (CSRF)", async () => {
        const r = await t.anon.com({ cabecalhos: { origin: "https://site-malicioso.example" } }).post("/api/auth/login", { email: ADMIN.email, senha: ADMIN.senha });
        expect(r.status).toBe(403);
        expect(r.corpo.erro.codigo).toBe("origem_nao_permitida");
        expect((await t.anon.com({ cabecalhos: { origin: "http://app.teste" } }).post("/api/auth/login", { email: ADMIN.email, senha: ADMIN.senha })).status).toBe(200);
    });
});

describe("Documento cifrado em repouso", () => {
    let t: App;
    beforeAll(async () => {
        t = await criarAppTeste();
    });
    afterAll(() => t.fechar());

    const arquivosNoDisco = (pasta: string): string[] =>
        readdirSync(pasta).flatMap((n) => (statSync(join(pasta, n)).isDirectory() ? arquivosNoDisco(join(pasta, n)) : [join(pasta, n)]));

    it("no disco o arquivo não é legível; o admin recebe o original; alteração no disco é detectada", async () => {
        const { adm, links } = await novoConsultor(t);
        expect((await enviar(t.anon, links.link, "320000001", "cifra@teste.local")).status).toBe(201);
        const sol = (await adm.get("/api/admin/solicitacoes")).corpo.itens.find((s: any) => s.email === "cifra@teste.local");

        const doc = await t.db.selectFrom("documentos").select("chave_armazenamento").where("id", "=", sol.documentoId).executeTakeFirstOrThrow();
        const arquivo = arquivosNoDisco(t.pasta).find((f) => f.replaceAll("\\", "/").endsWith(doc.chave_armazenamento))!;
        const bruto = readFileSync(arquivo);
        expect(bruto.subarray(0, 4).toString()).toBe("ELV1");
        expect(bruto.includes(PNG_TESTE.subarray(0, 8))).toBe(false); // nem a assinatura do PNG aparece

        const lido = await adm.get(`/api/admin/documentos/${sol.documentoId}`);
        expect(lido.status).toBe(200);
        expect(Buffer.compare(lido.corpo as Buffer, PNG_TESTE)).toBe(0);

        bruto[bruto.length - 1]! ^= 0xff; // muda um byte no disco
        writeFileSync(arquivo, bruto);
        const alterado = await adm.get(`/api/admin/documentos/${sol.documentoId}`);
        expect(alterado.status).toBe(500);
        expect(alterado.corpo.erro.codigo).toBe("arquivo_ilegivel");

        // o arquivo some do disco (ex.: pasta fora de um volume, apagada numa atualização): 404 com o motivo
        rmSync(arquivo);
        const sumiu = await adm.get(`/api/admin/documentos/${sol.documentoId}`);
        expect(sumiu.status).toBe(404);
        expect(sumiu.corpo.erro).toMatchObject({ codigo: "arquivo_ausente", mensagem: "O arquivo não está mais guardado no servidor. Peça para enviar de novo." });
    });
});

/** clamd falso: responde como o ClamAV (detecta a string de teste EICAR). */
const clamdFalso = () =>
    new Promise<{ servidor: Server; porta: number }>((ok) => {
        const servidor = createServer((s) => {
            const partes: Buffer[] = [];
            s.on("data", (d: Buffer) => {
                partes.push(d);
                const tudo = Buffer.concat(partes);
                if (tudo.subarray(-4).equals(Buffer.alloc(4))) s.end(tudo.includes(Buffer.from("EICAR")) ? "stream: Eicar-Test-Signature FOUND\0" : "stream: OK\0");
            });
        }).listen(0, "127.0.0.1", () => ok({ servidor, porta: (servidor.address() as { port: number }).port }));
    });

describe("Antivírus (clamd)", () => {
    let t: App;
    let falso: { servidor: Server; porta: number };
    beforeAll(async () => {
        falso = await clamdFalso();
        t = await criarAppTeste({ extras: { antivirus: new Clamd("127.0.0.1", falso.porta) } });
    });
    afterAll(async () => {
        await t.fechar();
        if (falso.servidor.listening) falso.servidor.close();
    });

    it("arquivo limpo passa; arquivo infectado é recusado, não é gravado e fica na auditoria", async () => {
        const { links } = await novoConsultor(t);
        expect((await enviar(t.anon, links.link, "330000001", "limpo@teste.local")).status).toBe(201);
        const antes = await t.db.selectFrom("documentos").select("id").execute();
        const infectado = { nome: "rg.png", conteudo: Buffer.concat([PNG_TESTE, Buffer.from("X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*")]), tipo: "image/png" };
        const r = await enviar(t.anon, links.link, "330000002", "virus@teste.local", infectado);
        expect(r.status).toBe(422);
        expect(r.corpo.erro.campos.documento).toMatch(/bloqueado/);
        expect((await t.db.selectFrom("documentos").select("id").execute()).length).toBe(antes.length);
        expect(await t.db.selectFrom("auditoria").select("acao").where("acao", "=", "documento.bloqueado_antivirus").executeTakeFirst()).toBeTruthy();
    });

    it("se o antivírus estiver fora do ar, o envio é recusado (503) em vez de gravar sem verificar", async () => {
        const { links } = await novoConsultor(t);
        await new Promise((ok) => falso.servidor.close(ok)); // antivírus cai
        const r = await enviar(t.anon, links.link, "330000003", "fora@teste.local");
        expect(r.status).toBe(503);
        expect(r.corpo.erro.codigo).toBe("antivirus_indisponivel");
        const gravado = await t.db.selectFrom("solicitacoes_cadastro").select("id").where("email", "=", "fora@teste.local").executeTakeFirst();
        expect(gravado).toBeUndefined();
    });
});

describe("Convites com validade, renovação e revogação", () => {
    let t: App;
    beforeAll(async () => {
        t = await criarAppTeste({ env: { CONVITE_DIAS: "30" } });
    });
    afterAll(() => t.fechar());

    it("links valem 30 dias; vencido deixa de funcionar e a pessoa recebe um link novo", async () => {
        const { cliente, links } = await novoConsultor(t);
        const dias = (Date.parse(links.validadeLink) - Date.now()) / 86_400_000;
        expect(dias).toBeGreaterThan(29.9);
        expect(dias).toBeLessThanOrEqual(30);

        await t.db.updateTable("convites").set({ expira_em: "2020-01-01T00:00:00.000Z" }).where("codigo", "=", codigo(links.link)).execute();
        expect((await t.anon.get(`/api/convites/${codigo(links.link)}`)).status).toBe(404);
        expect((await enviar(t.anon, links.link, "340000001", "venc@teste.local")).status).toBe(404);

        const novos = (await cliente.get("/api/equipe/links")).corpo;
        expect(novos.link).not.toBe(links.link);
        expect((await t.anon.get(`/api/convites/${codigo(novos.link)}`)).status).toBe(200);
    });

    it("a pessoa gera um link novo e o antigo para na hora", async () => {
        const { cliente, links } = await novoConsultor(t);
        const r = await cliente.post("/api/equipe/links/unico/renovar");
        expect(r.status).toBe(200);
        expect(r.corpo.link).not.toBe(links.link);
        expect((await t.anon.get(`/api/convites/${codigo(links.link)}`)).status).toBe(404);
        expect((await t.anon.get(`/api/convites/${codigo(r.corpo.link)}`)).status).toBe(200);
        expect((await cliente.post("/api/equipe/links/qualquer/renovar")).status).toBe(422);
    });

    it("o link antigo de \"convidar consultor\" continua valendo até vencer e cadastra como investidor", async () => {
        const { contaId } = await novoConsultor(t);
        await t.db
            .insertInto("convites")
            .values({ id: "antigo-1", codigo: "ANTIGO0001", consultor_id: contaId, tipo: "consultor", ativo: 1, criado_em: "2026-12-01T00:00:00.000Z", expira_em: "2099-01-01T00:00:00.000Z", renovado_em: null })
            .execute();
        expect((await enviar(t.anon, "x/convite/ANTIGO0001", "340000002", "antigo@teste.local")).status).toBe(201);
        const sol = await t.db.selectFrom("solicitacoes_cadastro").select(["perfil_solicitado", "indicador_id"]).where("email", "=", "antigo@teste.local").executeTakeFirstOrThrow();
        expect(sol).toEqual({ perfil_solicitado: "usuario", indicador_id: contaId });
    });

    it("o admin revoga os links de uma conta; só admin pode", async () => {
        const { adm, cliente, links, contaId } = await novoConsultor(t);
        expect((await cliente.post(`/api/admin/contas/${contaId}/convites/revogar`)).status).toBe(403);
        const r = await adm.post(`/api/admin/contas/${contaId}/convites/revogar`);
        expect(r.status).toBe(200);
        expect(r.corpo.revogados).toBe(1);
        expect((await t.anon.get(`/api/convites/${codigo(links.link)}`)).status).toBe(404);
        const auditoria = await t.db.selectFrom("auditoria").select("acao").where("acao", "=", "convite.revogado").where("alvo_id", "=", contaId).executeTakeFirst();
        expect(auditoria).toBeTruthy();
    });
});

describe("Link de definição de senha", () => {
    let t: App;
    beforeAll(async () => {
        t = await criarAppTeste();
    });
    afterAll(() => t.fechar());

    it("gerar um link novo invalida o anterior; só o mais recente funciona", async () => {
        const adm = await t.anon.entrar(ADMIN.email, ADMIN.senha);
        const r = await adm.formulario("/api/admin/contas", { ...dadosPessoais("Nina Nunes", gerarCpf("505606707"), "nina@teste.local"), perfil: "usuario" }, documentoTeste());
        expect(r.status).toBe(201);
        const primeiro = tokenDoLink(r.corpo.linkDefinirSenha);
        const novo = await adm.post(`/api/admin/contas/${r.corpo.contaId}/link-senha`);
        const segundo = tokenDoLink(novo.corpo.linkDefinirSenha);
        expect((await t.anon.get(`/api/auth/senha/${primeiro}`)).status).toBe(404);
        expect((await t.anon.post("/api/auth/senha", { token: primeiro, senha: "senha-nova-123" })).status).toBe(404);
        expect((await t.anon.get(`/api/auth/senha/${segundo}`)).status).toBe(200);
        expect((await t.anon.post("/api/auth/senha", { token: segundo, senha: "senha-nova-123" })).status).toBe(200);
        expect((await t.anon.post("/api/auth/senha", { token: segundo, senha: "outra-senha-123" })).status).toBe(404); // uso único
    });

    it("a nova senha precisa de letra e número e não pode ser o próprio e-mail", async () => {
        const adm = await t.anon.entrar(ADMIN.email, ADMIN.senha);
        const r = await adm.formulario("/api/admin/contas", { ...dadosPessoais("Otto Ortiz", gerarCpf("606707808"), "otto1@teste.local"), perfil: "usuario" }, documentoTeste());
        expect(r.status).toBe(201);
        const token = tokenDoLink(r.corpo.linkDefinirSenha);
        const soLetras = await t.anon.post("/api/auth/senha", { token, senha: "somenteletras" });
        expect(soLetras.status).toBe(422);
        expect(soLetras.corpo.erro.campos.senha).toBe("A senha precisa ter ao menos uma letra e um número.");
        expect((await t.anon.post("/api/auth/senha", { token, senha: "1234567890" })).status).toBe(422);
        const igual = await t.anon.post("/api/auth/senha", { token, senha: "OTTO1@teste.local" });
        expect(igual.status).toBe(422);
        expect(igual.corpo.erro.campos.senha).toBe("A senha não pode ser igual ao e-mail.");
        expect((await t.anon.post("/api/auth/senha", { token, senha: "senha-nova-123" })).status).toBe(200); // o link segue valendo
    });
});
