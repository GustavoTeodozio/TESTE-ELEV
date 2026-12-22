import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Correio, Mensagem } from "../src/modulos/email/correio";
import { type ClienteApi, dadosPessoais, documentoTeste, gerarCpf, tokenDoLink } from "../src/scripts/cliente-inject";
import { gerarSenhaProvisoria } from "../src/shared/senha";
import { ADMIN, criarAppTeste } from "./apoio";

/** Correio de mentira: guarda as mensagens; com `falhar`, recusa o envio como um SMTP fora do ar. */
const correioFalso = () => {
    const enviadas: Mensagem[] = [];
    const c = { falhar: false, enviadas, correio: { enviar: async (m) => { if (c.falhar) throw new Error("SMTP fora do ar"); enviadas.push(m); } } as Correio };
    return c;
};

const SENHA = "senha-teste-123";
const falso = correioFalso();
let t: Awaited<ReturnType<typeof criarAppTeste>>;
let adm: ClienteApi;
let link: string;

const senhaDoEmail = (m: Mensagem) => /Senha provisória: (\S+)/.exec(m.texto)?.[1] ?? "";

/** Cadastro pelo link de indicação e aprovação pelo admin. */
const cadastrarEAprovar = async (nome: string, base9: string, email: string) => {
    const r = await t.anon.formulario(`/api/convites/${link.split("/convite/")[1]}/cadastro`, dadosPessoais(nome, gerarCpf(base9), email), documentoTeste());
    expect(r.status, JSON.stringify(r.corpo)).toBe(201);
    const sol = (await adm.get("/api/admin/solicitacoes")).corpo.itens.find((s: any) => s.email === email);
    return { sol, ap: await adm.post(`/api/admin/solicitacoes/${sol.id}/aprovar`, {}) };
};

beforeAll(async () => {
    t = await criarAppTeste({ extras: { correio: falso.correio } });
    adm = await t.anon.entrar(ADMIN.email, ADMIN.senha);
    // a dona do link já tem conta, criada pelo admin: entra com a senha do e-mail e troca pela dela
    await adm.formulario("/api/admin/contas", { ...dadosPessoais("Lia Link", gerarCpf("626727828"), "lia@teste.local"), perfil: "usuario" }, documentoTeste());
    const provisoria = senhaDoEmail(falso.enviadas.find((m) => m.para === "lia@teste.local")!);
    const lia = await t.anon.entrar("lia@teste.local", provisoria);
    await lia.post("/api/conta/senha", { senhaAtual: provisoria, novaSenha: SENHA });
    link = (await lia.get("/api/equipe/links")).corpo.link;
});
afterAll(() => t.fechar());

describe("Senha provisória", () => {
    it("tem 8 caracteres, letras e números, sem os que se confundem (0, O, 1, l, I) e sem repetir entre sorteios", () => {
        const sorteadas = Array.from({ length: 200 }, () => gerarSenhaProvisoria());
        for (const s of sorteadas) {
            expect(s).toMatch(/^[a-zA-Z2-9]{8}$/);
            expect(s).toMatch(/[a-zA-Z].*[a-zA-Z]/);
            expect(s).toMatch(/\d.*\d/);
            expect(s).not.toMatch(/[0O1lI]/);
        }
        expect(new Set(sorteadas).size).toBe(sorteadas.length);
    });
});

describe("Acesso por e-mail na aprovação do cadastro pelo link", () => {
    let senhaProvisoria = "";
    let rui: ClienteApi;

    it("aprovar manda o e-mail com o endereço, o e-mail e a senha de 8 caracteres; o admin não recebe link", async () => {
        const { ap } = await cadastrarEAprovar("Rui Rocha", "636737838", "rui@teste.local");
        expect(ap.status, JSON.stringify(ap.corpo)).toBe(200);
        expect(ap.corpo).toMatchObject({ emailEnviado: true, emailFalhou: false, linkDefinirSenha: null, conta: { email: "rui@teste.local" } });
        const m = falso.enviadas.at(-1)!;
        expect(m.para).toBe("rui@teste.local");
        expect(m.assunto).toBe("Seu acesso à ELEV Invest");
        senhaProvisoria = senhaDoEmail(m);
        expect(senhaProvisoria).toMatch(/^[a-zA-Z2-9]{8}$/);
        expect(m.texto).toContain("http://app.teste/login");
        expect(m.texto).toContain("E-mail: rui@teste.local");
        expect(m.html).toContain(senhaProvisoria);
        expect(m.texto).toContain("Olá, Rui!");
    });

    it("a senha não fica aberta em lugar nenhum: nem na resposta nem na auditoria", async () => {
        const todas = await t.db.selectFrom("auditoria").selectAll().where("acao", "=", "acesso.email_enviado").execute();
        expect(JSON.stringify(todas)).not.toContain(senhaProvisoria);
        const auditoria = todas.filter((a) => String(a.detalhes).includes("rui@teste.local"));
        expect(auditoria).toHaveLength(1);
        expect(JSON.stringify(auditoria)).not.toContain(senhaProvisoria);
        const conta = await t.db.selectFrom("usuarios").select(["senha_hash", "trocar_senha"]).where("email", "=", "rui@teste.local").executeTakeFirstOrThrow();
        expect(conta.senha_hash).toMatch(/^scrypt\$/);
        expect(conta.trocar_senha).toBe(1);
    });

    it("entra com a senha do e-mail, mas até trocar só vê quem é, troca a senha ou sai", async () => {
        const login = await t.anon.post("/api/auth/login", { email: "rui@teste.local", senha: senhaProvisoria });
        expect(login.corpo.usuario).toMatchObject({ email: "rui@teste.local", trocarSenha: true });
        rui = await t.anon.entrar("rui@teste.local", senhaProvisoria);
        expect((await rui.get("/api/auth/eu")).corpo.usuario.trocarSenha).toBe(true);
        for (const url of ["/api/equipe/links", "/api/aportes?meus=1", "/api/conta"]) {
            const r = await rui.get(url);
            expect(r.status, url).toBe(403);
            expect(r.corpo.erro.codigo).toBe("trocar_senha");
        }
    });

    it("trocar a senha libera o painel e desliga a troca obrigatória; a senha do e-mail para de valer", async () => {
        const errada = await rui.post("/api/conta/senha", { senhaAtual: "outra-coisa1", novaSenha: "minhaSenha9" });
        expect(errada.status).toBe(422);
        const igual = await rui.post("/api/conta/senha", { senhaAtual: senhaProvisoria, novaSenha: senhaProvisoria });
        expect(igual.status).toBe(422);
        const ok = await rui.post("/api/conta/senha", { senhaAtual: senhaProvisoria, novaSenha: "minhaSenha9" });
        expect(ok.status, JSON.stringify(ok.corpo)).toBe(200);
        expect((await rui.get("/api/auth/eu")).corpo.usuario.trocarSenha).toBe(false);
        expect((await rui.get("/api/equipe/links")).status).toBe(200);
        expect((await t.anon.post("/api/auth/login", { email: "rui@teste.local", senha: senhaProvisoria })).status).toBe(401);
        expect((await t.anon.post("/api/auth/login", { email: "rui@teste.local", senha: "minhaSenha9" })).corpo.usuario.trocarSenha).toBe(false);
    });

    it("aprovar de novo não manda outro e-mail nem troca a senha", async () => {
        const antes = falso.enviadas.length;
        const sol = (await adm.get("/api/admin/solicitacoes?status=todas")).corpo.itens.find((s: any) => s.email === "rui@teste.local");
        const ap = await adm.post(`/api/admin/solicitacoes/${sol.id}/aprovar`, {});
        expect(ap.corpo).toMatchObject({ jaAprovada: true, emailEnviado: false, linkDefinirSenha: null });
        expect(falso.enviadas).toHaveLength(antes);
        expect((await t.anon.post("/api/auth/login", { email: "rui@teste.local", senha: "minhaSenha9" })).status).toBe(200);
    });

    it("se o e-mail falhar, a conta fica sem senha e o admin recebe o link de criar senha para repassar", async () => {
        falso.falhar = true;
        try {
            const { ap } = await cadastrarEAprovar("Sara Sol", "646747848", "sara@teste.local");
            expect(ap.status).toBe(200);
            expect(ap.corpo).toMatchObject({ emailEnviado: false, emailFalhou: true });
            expect(ap.corpo.linkDefinirSenha).toMatch(/\/definir-senha\?token=/);
            const conta = await t.db.selectFrom("usuarios").select(["senha_hash", "trocar_senha"]).where("email", "=", "sara@teste.local").executeTakeFirstOrThrow();
            expect(conta).toEqual({ senha_hash: null, trocar_senha: 0 });
            expect(await t.db.selectFrom("auditoria").select("id").where("acao", "=", "acesso.email_falhou").execute()).toHaveLength(1);
            // o link funciona como antes, e quem cria a senha pelo link não precisa trocar de novo
            await t.anon.post("/api/auth/senha", { token: tokenDoLink(ap.corpo.linkDefinirSenha), senha: "saraSenha7" });
            expect((await t.anon.post("/api/auth/login", { email: "sara@teste.local", senha: "saraSenha7" })).corpo.usuario.trocarSenha).toBe(false);
        } finally {
            falso.falhar = false;
        }
    });

    it("conta criada à mão pelo admin também recebe login e senha provisória por e-mail", async () => {
        const antes = falso.enviadas.length;
        const c = await adm.formulario("/api/admin/contas", { ...dadosPessoais("Tito Manual", gerarCpf("656757858"), "tito@teste.local"), perfil: "usuario" }, documentoTeste());
        expect(c.status).toBe(201);
        expect(c.corpo).toMatchObject({ emailEnviado: true, emailFalhou: false, linkDefinirSenha: null });
        expect(falso.enviadas).toHaveLength(antes + 1);
        const msg = falso.enviadas.at(-1)!;
        expect(msg.para).toBe("tito@teste.local");
        const senha = senhaDoEmail(msg);
        const login = await t.anon.post("/api/auth/login", { email: "tito@teste.local", senha });
        expect(login.corpo.usuario.trocarSenha).toBe(true);
    });

    it("conta criada à mão: se o e-mail falhar, o admin recebe o link de criar senha", async () => {
        falso.falhar = true;
        try {
            const c = await adm.formulario("/api/admin/contas", { ...dadosPessoais("Lu Manual", gerarCpf("767868969"), "lu@teste.local"), perfil: "usuario" }, documentoTeste());
            expect(c.status).toBe(201);
            expect(c.corpo).toMatchObject({ emailEnviado: false, emailFalhou: true });
            expect(c.corpo.linkDefinirSenha).toMatch(/\/definir-senha\?token=/);
        } finally {
            falso.falhar = false;
        }
    });
});

describe("Sem e-mail configurado", () => {
    it("a aprovação devolve o link de criar senha, como antes", async () => {
        const s = await criarAppTeste();
        try {
            const a = await s.anon.entrar(ADMIN.email, ADMIN.senha);
            const geral = (await a.get("/api/admin/links-gerais")).corpo.unico.link;
            const r = await s.anon.formulario(`/api/convites/${geral.split("/convite/")[1]}/cadastro`, dadosPessoais("Uma Una", gerarCpf("666767868"), "una@teste.local"), documentoTeste());
            expect(r.status).toBe(201);
            const sol = (await a.get("/api/admin/solicitacoes")).corpo.itens.find((x: any) => x.email === "una@teste.local");
            const ap = await a.post(`/api/admin/solicitacoes/${sol.id}/aprovar`, {});
            expect(ap.corpo).toMatchObject({ emailEnviado: false, emailFalhou: false });
            expect(ap.corpo.linkDefinirSenha).toMatch(/\/definir-senha\?token=/);
        } finally {
            await s.fechar();
        }
    });
});

describe("Ações em massa do admin em Contas", () => {
    it("libera a comissão de todas as contas de investidor guardadas; só o admin pode", async () => {
        const lia = await t.anon.entrar("lia@teste.local", SENHA);
        expect((await lia.post("/api/admin/contas/liberar-comissao-todas", {})).status).toBe(403);
        const r = await adm.post("/api/admin/contas/liberar-comissao-todas", {});
        expect(r.status, JSON.stringify(r.corpo)).toBe(200);
        expect(r.corpo.liberadas).toBeGreaterThan(0);
        const contas = (await adm.get("/api/admin/contas")).corpo.itens.filter((c: any) => c.perfil === "usuario" && c.status === "ativo");
        expect(contas.every((c: any) => c.comissaoLiberada === 1)).toBe(true);
        expect((await adm.post("/api/admin/contas/liberar-comissao-todas", {})).corpo.liberadas).toBe(0);
    });

    /** Inicia o envio em segundo plano e espera terminar, como a tela faz. */
    const enviarATodos = async () => {
        const inicio = await adm.post("/api/admin/contas/enviar-acesso-todos", {});
        expect(inicio.status, JSON.stringify(inicio.corpo)).toBe(202);
        expect(inicio.corpo).toMatchObject({ terminadoEm: null, total: expect.any(Number) });
        for (let i = 0; i < 200; i++) {
            const { envio } = (await adm.get("/api/admin/contas/enviar-acesso-todos")).corpo;
            if (envio?.terminadoEm) return envio;
            await new Promise((ok) => setTimeout(ok, 20));
        }
        throw new Error("o envio não terminou");
    };

    it("manda a todos os investidores ativos o link de criar senha, em segundo plano; quem já tem senha segue entrando com ela; falha não para os outros", async () => {
        expect((await adm.get("/api/admin/contas/enviar-acesso-todos")).corpo.envio).toBeNull();
        const contas = (await adm.get("/api/admin/contas")).corpo.itens.filter((c: any) => c.perfil === "usuario" && c.status === "ativo");
        const antes = falso.enviadas.length;
        const envio = await enviarATodos();
        expect(envio).toMatchObject({ total: contas.length, enviados: contas.length, falhas: [] });
        const novas = falso.enviadas.slice(antes);
        expect(novas.map((m) => m.para).sort()).toEqual(contas.map((c: any) => c.email).sort());
        const daLia = novas.find((m) => m.para === "lia@teste.local")!;
        expect(daLia.assunto).toBe("Crie sua senha na ELEV Invest");
        // a senha atual continua valendo; o link troca por uma nova
        expect((await t.anon.post("/api/auth/login", { email: "lia@teste.local", senha: SENHA })).status).toBe(200);
        const link = /https?:\/\/\S+definir-senha\?token=\S+/.exec(daLia.texto)![0];
        expect((await t.anon.post("/api/auth/senha", { token: tokenDoLink(link), senha: "senha-nova-456" })).status).toBeLessThan(300);
        expect((await t.anon.post("/api/auth/login", { email: "lia@teste.local", senha: "senha-nova-456" })).status).toBe(200);

        falso.falhar = true;
        const comFalha = await enviarATodos();
        falso.falhar = false;
        expect(comFalha.enviados).toBe(0);
        expect(comFalha.falhas).toHaveLength(contas.length);

        const lia = await t.anon.entrar("lia@teste.local", "senha-nova-456");
        expect((await lia.post("/api/admin/contas/enviar-acesso-todos", {})).status).toBe(403);
        expect((await lia.get("/api/admin/contas/enviar-acesso-todos")).status).toBe(403);
    });
});

describe("Chave › Enviar por e-mail: o link de criar senha sai sozinho para o e-mail cadastrado", () => {
    it("gera um link novo, manda para o e-mail da conta e devolve o link; o anterior deixa de valer; falha vira 502 e o admin copia o link", async () => {
        const rui = (await adm.get("/api/admin/contas")).corpo.itens.find((c: any) => c.email === "rui@teste.local");
        const anterior = (await adm.post(`/api/admin/contas/${rui.id}/link-senha`)).corpo.linkDefinirSenha as string;

        const antes = falso.enviadas.length;
        const r = await adm.post(`/api/admin/contas/${rui.id}/link-senha/email`);
        expect(r.status, JSON.stringify(r.corpo)).toBe(200);
        expect(r.corpo.email).toBe("rui@teste.local");
        const msg = falso.enviadas.at(-1)!;
        expect(falso.enviadas.length).toBe(antes + 1);
        expect(msg.para).toBe("rui@teste.local");
        expect(msg.assunto).toBe("Crie sua senha na ELEV Invest");
        expect(msg.texto).toContain(r.corpo.linkDefinirSenha);

        // o link mostrado antes foi invalidado pelo novo; o do e-mail vale
        expect((await t.anon.post("/api/auth/senha", { token: tokenDoLink(anterior), senha: "senha-velha-789" })).status).toBeGreaterThanOrEqual(400);
        expect((await t.anon.post("/api/auth/senha", { token: tokenDoLink(r.corpo.linkDefinirSenha), senha: "senha-rui-789" })).status).toBeLessThan(300);

        falso.falhar = true;
        const falhou = await adm.post(`/api/admin/contas/${rui.id}/link-senha/email`);
        falso.falhar = false;
        expect(falhou.status).toBe(502);
        expect(falhou.corpo.erro.mensagem).toMatch(/Copie o link/);

        expect((await adm.post("/api/admin/contas/nao-existe/link-senha/email")).status).toBe(404);
        const ruiCliente = await t.anon.entrar("rui@teste.local", "senha-rui-789");
        expect((await ruiCliente.post(`/api/admin/contas/${rui.id}/link-senha/email`)).status).toBe(403);
    });
});

describe("Esqueci minha senha (tela de entrada)", () => {
    const esperarEmail = async (para: string, antes: number) => {
        for (let i = 0; i < 50; i++) {
            const m = falso.enviadas.slice(antes).find((x) => x.para === para);
            if (m) return m;
            await new Promise((r) => setTimeout(r, 20));
        }
        return null;
    };

    it("conta ativa recebe o link de criar senha nova (vale 1 hora); o link funciona e troca a senha", async () => {
        const antes = falso.enviadas.length;
        const r = await t.anon.post("/api/auth/recuperar", { email: "  RUI@teste.local " });
        expect(r.status).toBe(202);
        expect(r.corpo).toEqual({ ok: true });
        const msg = await esperarEmail("rui@teste.local", antes);
        expect(msg?.assunto).toBe("Crie uma senha nova na ELEV Invest");
        expect(msg?.texto).toContain("1 hora");
        const link = /https?:\/\/\S+definir-senha\?token=\S+/.exec(msg!.texto)![0];
        expect((await t.anon.post("/api/auth/senha", { token: tokenDoLink(link), senha: "senha-recuperada-1" })).status).toBeLessThan(300);
        expect((await t.anon.post("/api/auth/login", { email: "rui@teste.local", senha: "senha-recuperada-1" })).status).toBe(200);
    });

    it("e-mail sem conta: a mesma resposta e nenhum e-mail sai (a tela não revela quem tem conta)", async () => {
        const antes = falso.enviadas.length;
        const r = await t.anon.post("/api/auth/recuperar", { email: "ninguem@teste.local" });
        expect(r.status).toBe(202);
        expect(r.corpo).toEqual({ ok: true });
        await new Promise((res) => setTimeout(res, 150));
        expect(falso.enviadas.length).toBe(antes);
        expect((await t.anon.post("/api/auth/recuperar", { email: "isso-nao-e-email" })).status).toBe(422);
    });

    it("muitos pedidos para o mesmo e-mail em uma hora: 429", async () => {
        const pedir = () => t.anon.post("/api/auth/recuperar", { email: "lote@teste.local" });
        for (let i = 0; i < 3; i++) expect((await pedir()).status).toBe(202);
        const r = await pedir();
        expect(r.status).toBe(429);
    });
});
