import { chaveDosDocumentos } from "../armazenamento/chave";
import { ArmazenamentoCriptografado } from "../armazenamento/criptografado";
import { DiscoPrivado } from "../armazenamento/disco-privado";
import { carregarConfig } from "../config";
import { criarDb } from "../db/conexao";
import { migrarParaUltima } from "../db/migrar";

/**
 * Cifra os documentos gravados antes da criptografia em repouso (idempotente: pula os já cifrados).
 * Rode uma vez, com a mesma DOCUMENTOS_CHAVE que a API vai usar.
 */
try {
    process.loadEnvFile(".env");
} catch {
    /* sem .env */
}
const config = carregarConfig();
const db = criarDb(config.DB_PATH);
await migrarParaUltima(db);
const chave = chaveDosDocumentos(config);
const disco = new DiscoPrivado(config.STORAGE_DIR);

let cifrados = 0;
let jaEstavam = 0;
for (const doc of await db.selectFrom("documentos").select(["id", "chave_armazenamento"]).execute()) {
    const bruto = await disco.ler(doc.chave_armazenamento);
    if (ArmazenamentoCriptografado.estaCifrado(bruto)) {
        jaEstavam++;
        continue;
    }
    await disco.substituir(doc.chave_armazenamento, ArmazenamentoCriptografado.cifrar(chave, bruto));
    cifrados++;
}
console.log(`Documentos cifrados agora: ${cifrados}. Já estavam cifrados: ${jaEstavam}.`);
await db.destroy();
