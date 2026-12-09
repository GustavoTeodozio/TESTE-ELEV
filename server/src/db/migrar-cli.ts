import { carregarConfig } from "../config";
import { criarDb } from "./conexao";
import { migrarParaUltima } from "./migrar";

try {
    process.loadEnvFile(".env");
} catch {
    /* sem .env */
}
const config = carregarConfig();
const db = criarDb(config.DB_PATH);
const aplicadas = await migrarParaUltima(db);
console.log(aplicadas.length ? `Migrações aplicadas: ${aplicadas.join(", ")}` : "Banco já está na última versão.");
await db.destroy();
