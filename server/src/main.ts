import { montarArquivos } from "./armazenamento/montar";
import { construirApp, proxyConfiavel } from "./app";
import { carregarConfig } from "./config";
import { abrirBanco } from "./db/conexao";
import { migrarParaUltima } from "./db/migrar";
import { garantirAdminInicial } from "./modulos/auth/servico";
import { descreverCorreio, montarCorreio } from "./modulos/email/correio";
import { descreverPagamentos, montarPagamentos } from "./modulos/pagamentos/montar";

try {
    process.loadEnvFile(".env");
} catch {
    // sem .env: usa variáveis do ambiente e os padrões
}

const config = carregarConfig();
const db = abrirBanco(config);
console.log(config.DATABASE_URL ? `Banco: Postgres (schema ${config.DB_SCHEMA})` : `Banco: SQLite (${config.DB_PATH})`);
const aplicadas = await migrarParaUltima(db);
if (aplicadas.length) console.log(`Migrações aplicadas: ${aplicadas.join(", ")}`);

const pagamentos = montarPagamentos(config);
const correio = montarCorreio(config);
const ctx = { db, ...montarArquivos(config), config, pagamentos, correio };
console.log(descreverPagamentos(config, pagamentos));
console.log(descreverCorreio(config, correio));
const proxy = proxyConfiavel(config);
if (proxy === false && config.NODE_ENV === "production") {
    console.warn("Aviso: TRUST_PROXY=false em produção. Atrás do proxy do Easypanel, todos parecem vir do mesmo IP (limites de login e cadastro valem para todos juntos). Use TRUST_PROXY=auto.");
} else console.log(`Proxy confiável: ${proxy === false ? "nenhum" : proxy}`);
console.log(`Conferência de senhas em paralelo: ${process.env.UV_THREADPOOL_SIZE ?? "4"}`);
if (!ctx.antivirus.ativo) console.warn("Aviso: sem antivírus (CLAMAV_HOST vazio). Documentos enviados não passam por verificação de vírus.");
if (await garantirAdminInicial(ctx)) console.log(`Administrador inicial criado: ${config.ADMIN_EMAIL}`);

const app = await construirApp(ctx);
// backlog: fila de conexões esperando atendimento no pico (o padrão é 511); o sistema limita pelo próprio teto
await app.listen({ port: config.PORT, host: config.HOST, backlog: 2048 });
console.log(`API da ELEV em http://${config.HOST}:${config.PORT}`);

const encerrar = async () => {
    await app.close();
    await db.destroy();
    process.exit(0);
};
process.on("SIGINT", encerrar);
process.on("SIGTERM", encerrar);
