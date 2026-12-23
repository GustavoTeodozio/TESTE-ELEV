import { readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Correio, Mensagem } from "../src/modulos/email/correio";
import { type ClienteApi, dadosPessoais, documentoTeste, gerarCpf, PNG_TESTE, tokenDoLink } from "../src/scripts/cliente-inject";
import { ADMIN, criarAppTeste } from "./apoio";

const SENHA = "senha-teste-123";
const enviadas: Mensagem[] = [];
let emailFora = true; // fora do ar enquanto as contas são criadas: o admin recebe o link de criar senha
const correio: Correio = {
    enviar: async (m) => {
        if (emailFora) throw new Error("SMTP fora do ar");
        enviadas.push(m);
    },
};

let t: Awaited<ReturnType<typeof criarAppTeste>>;
let adm: ClienteApi;
let perdida: { id: string; cliente: ClienteApi };
let intacta: { id: string; cliente: ClienteApi };

const arquivosNoDisco = (pasta: string): string[] =>
    readdirSync(pasta).flatMap((n) => (statSync(join(pasta, n)).isDirectory() ? arquivosNoDisco(join(pasta, n)) : [join(pasta, n)]));

const criarConta = async (nome: string, base9: string, email: string) => {
    const c = await adm.formulario("/api/admin/contas", { ...dadosPessoais(nome, gerarCpf(base9), email), perfil: "usuario", consentimentoDeclarado: "true" }, documentoTeste());
    expect(c.status, JSON.stringify(c.corpo)).toBe(201);
    await t.anon.post("/api/auth/senha", { token: tokenDoLink(c.corpo.linkDefinirSenha), senha: SENHA });
    return { id: c.corpo.contaId as string, cliente: await t.anon.entrar(email, SENHA) };
};

beforeAll(async () => {
    t = await criarAppTeste({ extras: { correio } });
    adm = await t.anon.entrar(ADMIN.email, ADMIN.senha);
    perdida = await criarConta("Débora Documento", "777888999", "debora@teste.local");
    intacta = await criarConta("Ícaro Intacto", "888999000", "icaro@teste.local");
    emailFora = false;
    // o arquivo da Débora some do disco (como numa atualização sem volume)
    const doc = await t.db
        .selectFrom("usuarios as u")
        .innerJoin("documentos as d", "d.id", "u.documento_id")
        .select("d.chave_armazenamento")
        .where("u.id", "=", perdida.id)
        .executeTakeFirstOrThrow();
    rmSync(arquivosNoDisco(t.pasta).find((f) => f.replaceAll("\\", "/").endsWith(doc.chave_armazenamento))!);
});
afterAll(() => t.fechar());

describe("Documento com foto que se perdeu", () => {
    it("o admin confere: só a conta sem o arquivo aparece; investidor não confere", async () => {
        expect((await perdida.cliente.post("/api/admin/documentos/conferir")).status).toBe(403);
        const r = await adm.post("/api/admin/documentos/conferir");
        expect(r.status, JSON.stringify(r.corpo)).toBe(200);
        expect(r.corpo.conferidas).toBeGreaterThanOrEqual(2);
        expect(r.corpo.emailLigado).toBe(true);
        expect(r.corpo.faltando).toEqual([{ id: perdida.id, nome: "Débora Documento", email: "debora@teste.local", motivo: "ausente", pedidoEm: null }]);
    });

    it("sem pedido, a pessoa não troca o documento", async () => {
        expect((await intacta.cliente.get("/api/conta/documento")).corpo).toEqual({ pedidoEm: null });
        const r = await intacta.cliente.formulario("/api/conta/documento", {}, documentoTeste());
        expect(r.status).toBe(409);
        expect(r.corpo.erro.codigo).toBe("documento_nao_pedido");
    });

    it("o admin pede: a pessoa recebe e-mail e aviso no sino, e vê o pedido", async () => {
        expect((await perdida.cliente.post(`/api/admin/contas/${perdida.id}/pedir-documento`)).status).toBe(403);
        const r = await adm.post(`/api/admin/contas/${perdida.id}/pedir-documento`);
        expect(r.status, JSON.stringify(r.corpo)).toBe(200);
        expect(r.corpo).toMatchObject({ id: perdida.id, email: "enviado" });
        expect(enviadas.at(-1)).toMatchObject({ para: "debora@teste.local", assunto: "Envie de novo seu documento com foto" });
        expect(enviadas.at(-1)!.texto).toContain("/login");
        expect((await perdida.cliente.get("/api/conta/documento")).corpo.pedidoEm).toBeTruthy();
        const sino = (await perdida.cliente.get("/api/notificacoes")).corpo.itens;
        expect(sino.some((n: { titulo: string }) => n.titulo === "Envie de novo seu documento com foto")).toBe(true);
        expect((await adm.post("/api/admin/documentos/conferir")).corpo.faltando[0].pedidoEm).toBeTruthy();
        expect((await adm.post("/api/admin/contas/nao-existe/pedir-documento")).status).toBe(404);
    });

    it("a pessoa anexa (só imagem ou PDF): o pedido some, o admin é avisado e o documento abre de novo", async () => {
        const errado = await perdida.cliente.formulario("/api/conta/documento", {}, { nome: "x.txt", conteudo: Buffer.from("texto"), tipo: "text/plain" });
        expect(errado.status).toBe(422);
        const r = await perdida.cliente.formulario("/api/conta/documento", {}, documentoTeste("rg-novo.png"));
        expect(r.status, JSON.stringify(r.corpo)).toBe(200);
        expect((await perdida.cliente.get("/api/conta/documento")).corpo).toEqual({ pedidoEm: null });
        expect((await adm.post("/api/admin/documentos/conferir")).corpo.faltando).toEqual([]);
        const contas = (await adm.get("/api/admin/contas")).corpo.itens as { id: string; documentoId: string }[];
        const lido = await adm.get(`/api/admin/documentos/${contas.find((c) => c.id === perdida.id)!.documentoId}`);
        expect(lido.status).toBe(200);
        expect(Buffer.compare(lido.corpo as Buffer, PNG_TESTE)).toBe(0);
        const sinoAdmin = (await adm.get("/api/notificacoes")).corpo.itens;
        expect(sinoAdmin.some((n: { titulo: string }) => n.titulo === "Documento enviado de novo")).toBe(true);
    });
});

describe("Conferir e pedir automaticamente (um clique)", () => {
    it("pede só para quem está sem o arquivo e ainda não recebeu; e-mails em segundo plano; repetir não manda de novo", async () => {
        // agora o arquivo do Ícaro some
        const doc = await t.db
            .selectFrom("usuarios as u")
            .innerJoin("documentos as d", "d.id", "u.documento_id")
            .select("d.chave_armazenamento")
            .where("u.id", "=", intacta.id)
            .executeTakeFirstOrThrow();
        rmSync(arquivosNoDisco(t.pasta).find((f) => f.replaceAll("\\", "/").endsWith(doc.chave_armazenamento))!);
        expect((await intacta.cliente.post("/api/admin/documentos/pedir-automatico")).status).toBe(403);

        const antes = enviadas.length;
        const r = await adm.post("/api/admin/documentos/pedir-automatico");
        expect(r.status, JSON.stringify(r.corpo)).toBe(200);
        expect(r.corpo).toMatchObject({ pedidosNovos: 1, jaPedidos: 0, envio: { total: 1 } });
        expect(r.corpo.faltando).toEqual([expect.objectContaining({ id: intacta.id, motivo: "ausente", pedidoEm: expect.any(String) })]);
        // o pedido já vale na hora (faixa e sino); o e-mail sai em segundo plano
        expect((await intacta.cliente.get("/api/conta/documento")).corpo.pedidoEm).toBeTruthy();
        for (let i = 0; i < 50 && !(await adm.get("/api/admin/documentos/pedir-automatico")).corpo.envio?.terminadoEm; i++) await new Promise((ok) => setTimeout(ok, 20));
        expect((await adm.get("/api/admin/documentos/pedir-automatico")).corpo.envio).toMatchObject({ total: 1, enviados: 1, falhas: [] });
        expect(enviadas.slice(antes).map((m) => m.para)).toEqual(["icaro@teste.local"]);

        const de_novo = await adm.post("/api/admin/documentos/pedir-automatico");
        expect(de_novo.corpo).toMatchObject({ pedidosNovos: 0, jaPedidos: 1, envio: null });
        expect(enviadas.length).toBe(antes + 1);
    });
});
