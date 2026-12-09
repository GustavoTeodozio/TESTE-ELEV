import { createHash, randomBytes, randomUUID } from "node:crypto";

export const novoId = () => randomUUID();

const ALFABETO = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sem 0/O, 1/l/I

/** Código curto e difícil de adivinhar, para links de convite. */
export const codigoAleatorio = (tamanho = 10) => {
    const bytes = randomBytes(tamanho);
    return [...bytes].map((b) => ALFABETO[b % ALFABETO.length]).join("");
};

/** Token secreto (vai para o navegador) e seu hash (fica no banco). */
export const novoToken = () => {
    const token = randomBytes(32).toString("base64url");
    return { token, hash: hashToken(token) };
};
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
