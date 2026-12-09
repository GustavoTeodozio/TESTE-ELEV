import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Config } from "../config";

/**
 * Chave dos documentos. Produção: DOCUMENTOS_CHAVE (obrigatória, validada no config).
 * Desenvolvimento sem a variável: cria uma chave local em data/chave-documentos.key (fora do git).
 */
export const chaveDosDocumentos = (config: Config): Buffer => {
    if (config.DOCUMENTOS_CHAVE) return Buffer.from(config.DOCUMENTOS_CHAVE, "base64");
    if (config.NODE_ENV === "production") throw new Error("DOCUMENTOS_CHAVE é obrigatória em produção.");
    if (config.NODE_ENV === "test" || config.DB_PATH === ":memory:") return randomBytes(32);
    const arquivo = join(dirname(config.DB_PATH), "chave-documentos.key");
    if (!existsSync(arquivo)) {
        mkdirSync(dirname(arquivo), { recursive: true });
        writeFileSync(arquivo, randomBytes(32).toString("base64"), { mode: 0o600, flag: "wx" });
        console.warn(`Chave local de documentos criada em ${arquivo} (só para desenvolvimento; em produção use DOCUMENTOS_CHAVE).`);
    }
    return Buffer.from(readFileSync(arquivo, "utf8").trim(), "base64");
};
