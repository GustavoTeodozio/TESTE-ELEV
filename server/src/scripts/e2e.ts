import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { montarArquivos } from "../armazenamento/montar";
import { construirApp } from "../app";
import { carregarConfig } from "../config";
import { criarDb } from "../db/conexao";
import { migrarParaUltima } from "../db/migrar";
import { garantirAdminInicial } from "../modulos/auth/servico";
import type { Contexto } from "../contexto";
import type { Correio } from "../modulos/email/correio";
import { ClienteApi, dadosPessoais, documentoTeste, gerarCpf } from "./cliente-inject";
import { montarRedeDemo, SENHA_DEMO } from "./roteiro-demo";

/**
 * API descartável para os testes de interface (Playwright): banco em memória, arquivos numa pasta temporária,
 * rede de demonstração montada pelo fluxo normal e um cadastro pendente para o administrador analisar.
 */
const config = carregarConfig({
    ...process.env,
    NODE_ENV: "test",
    PORT: process.env.PORT || "3334",
    DB_PATH: ":memory:",
    STORAGE_DIR: mkdtempSync(join(tmpdir(), "elev-e2e-")),
    APP_URL: process.env.APP_URL || "http://localhost:5180",
    ADMIN_EMAIL: "admin@elev.demo",
    ADMIN_SENHA: "admin-demo-2026",
    ADMIN_NOME: "Administração ELEV",
    // todos os cadastros da demonstração e dos testes saem do mesmo IP local
    LIMITE_CADASTROS_IP_DIA: "1000",
    LIMITE_CADASTRO_TENTATIVAS_IP_HORA: "1000",
    LIMITE_CADASTROS_CONVITE_DIA: "1000",
    LIMITE_LOGIN_FALHAS_IP: "1000",
});
const db = criarDb(config.DB_PATH);
await migrarParaUltima(db);
// e-mails de mentira: cada mensagem vira um arquivo <endereço>.json na pasta E2E_EMAILS, que os testes de tela leem
const pastaEmails = process.env.E2E_EMAILS;
if (pastaEmails) {
    rmSync(pastaEmails, { recursive: true, force: true });
    mkdirSync(pastaEmails, { recursive: true });
}
const correio: Correio | null = pastaEmails ? { enviar: async (m) => writeFileSync(join(pastaEmails, `${m.para}.json`), JSON.stringify(m)) } : null;
// sem e-mail enquanto a rede de demonstração é montada (ela ativa as contas pelo link de criar senha); liga antes de abrir a porta
const ctx: Contexto = { db, ...montarArquivos(config), config, correio: null };
await garantirAdminInicial(ctx);
const app = await construirApp(ctx, { log: false });
await montarRedeDemo(app, { email: config.ADMIN_EMAIL!, senha: config.ADMIN_SENHA! });

// cadastro pendente: Paula, indicada por Ana pelo link de indicação dela
const ana = await new ClienteApi(app).entrar("ana@elev.demo", SENHA_DEMO);
const links = (await ana.get("/api/equipe/links")).corpo as { link: string };
const paula = await new ClienteApi(app).formulario(
    `/api/convites/${links.link.split("/convite/")[1]}/cadastro`,
    dadosPessoais("Paula Pendente", gerarCpf("777000333"), "paula@elev.demo"),
    documentoTeste(),
);
if (paula.status !== 201) throw new Error(`Cadastro pendente de demonstração falhou: ${paula.status} ${JSON.stringify(paula.corpo)}`);

// Ivo tem também um aporte antigo (jun/2026): 6 meses de rendimento creditados (R$ 3.600) para os testes de saque
const ivo = await new ClienteApi(app).entrar("ivo@elev.demo", SENHA_DEMO);
const antigo = await ivo.post("/api/aportes", { valorCentavos: 20_000_00, dataAporte: "2026-06-01" });
if (antigo.status !== 201) throw new Error(`Aporte antigo de demonstração falhou: ${antigo.status} ${JSON.stringify(antigo.corpo)}`);
const admE2e = await new ClienteApi(app).entrar(config.ADMIN_EMAIL!, config.ADMIN_SENHA!);
const confirmado = await admE2e.post(`/api/admin/aportes/${antigo.corpo.id}/confirmar-pagamento`);
if (confirmado.status !== 200) throw new Error(`Confirmação do aporte antigo falhou: ${confirmado.status} ${JSON.stringify(confirmado.corpo)}`);

ctx.correio = correio;
await app.listen({ port: config.PORT, host: "127.0.0.1" });
console.log(`API e2e em http://127.0.0.1:${config.PORT}`);
