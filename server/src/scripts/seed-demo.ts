import { montarArquivos } from "../armazenamento/montar";
import { construirApp } from "../app";
import { carregarConfig } from "../config";
import { criarDb } from "../db/conexao";
import { migrarParaUltima } from "../db/migrar";
import { garantirAdminInicial } from "../modulos/auth/servico";
import { montarRedeDemo, SENHA_DEMO } from "./roteiro-demo";

/** Popula o banco local com a rede de demonstração (A → B → C e três investidores). Só em desenvolvimento. */
try {
    process.loadEnvFile(".env");
} catch {
    /* sem .env */
}
const env = {
    ...process.env,
    ADMIN_EMAIL: process.env.ADMIN_EMAIL || "admin@elev.demo",
    ADMIN_SENHA: process.env.ADMIN_SENHA || "admin-demo-2026",
    // a demonstração faz vários cadastros a partir do mesmo IP local
    LIMITE_CADASTROS_IP_DIA: "1000",
    LIMITE_CADASTROS_CONVITE_DIA: "1000",
};
const config = carregarConfig(env);
if (config.NODE_ENV === "production") throw new Error("O roteiro de demonstração não roda em produção.");

const db = criarDb(config.DB_PATH);
await migrarParaUltima(db);
const ctx = { db, ...montarArquivos(config), config };
await garantirAdminInicial(ctx);

const jaTem = await db.selectFrom("usuarios").select("id").where("email", "=", "ana@elev.demo").executeTakeFirst();
if (jaTem) {
    console.log("A rede de demonstração já existe. Nada a fazer.");
} else {
    const app = await construirApp(ctx, { log: false });
    await montarRedeDemo(app, { email: config.ADMIN_EMAIL!, senha: config.ADMIN_SENHA! });
    await app.close();
    console.log("Rede de demonstração criada:");
    console.log(`  admin:      ${config.ADMIN_EMAIL} / ${config.ADMIN_SENHA}`);
    console.log(`  consultores: ana@ → bruno@ → carla@elev.demo  (senha ${SENHA_DEMO})`);
    console.log(`  investidores: igor@ (de Carla), ivo@ (de Bruno), iara@ (de Ana)  (senha ${SENHA_DEMO})`);
}
await db.destroy();
