import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { montarArquivos } from "../src/armazenamento/montar";
import { construirApp } from "../src/app";
import { carregarConfig } from "../src/config";
import { criarDb } from "../src/db/conexao";
import { migrarParaUltima } from "../src/db/migrar";
import { criarDbPostgresTeste } from "./postgres-teste";
import { garantirAdminInicial } from "../src/modulos/auth/servico";
import type { Contexto } from "../src/contexto";
import { ClienteApi } from "../src/scripts/cliente-inject";

export const ADMIN = { email: "admin@teste.local", senha: "senha-admin-teste" };

/** App completo com banco em memória e pasta temporária para documentos. */
export const criarAppTeste = async (opcoes: { env?: Record<string, string>; extras?: Partial<Pick<Contexto, "antivirus" | "pagamentos" | "correio">> } = {}) => {
    const { env = {}, extras = {} } = opcoes;
    const pasta = mkdtempSync(join(tmpdir(), "elev-teste-"));
    const config = carregarConfig({
        NODE_ENV: "test",
        APP_URL: "http://app.teste",
        ADMIN_EMAIL: ADMIN.email,
        ADMIN_SENHA: ADMIN.senha,
        // os testes de fluxo fazem muitos cadastros do mesmo "IP": limites altos (os limites têm testes próprios)
        LIMITE_CADASTROS_IP_DIA: "1000",
        LIMITE_CADASTRO_TENTATIVAS_IP_HORA: "1000",
        LIMITE_CADASTROS_CONVITE_DIA: "1000",
        EMAIL_INTERVALO_MS: "0", // sem pausa entre e-mails nos testes
        ...env,
    });
    const db = process.env.TESTE_BANCO === "postgres" ? await criarDbPostgresTeste() : criarDb(":memory:");
    await migrarParaUltima(db);
    const ctx = { db, ...montarArquivos(config, pasta), ...extras, config };
    await garantirAdminInicial(ctx);
    const app = await construirApp(ctx);
    return {
        app,
        db,
        config,
        pasta,
        anon: new ClienteApi(app),
        fechar: async () => {
            await app.close();
            await db.destroy();
            rmSync(pasta, { recursive: true, force: true });
        },
    };
};
