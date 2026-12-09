import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve, sep } from "node:path";
import { randomUUID } from "node:crypto";
import type { Armazenamento } from "./armazenamento";

const CHAVE_VALIDA = /^\d{4}\/\d{2}\/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$/;

export class DiscoPrivado implements Armazenamento {
    private readonly raiz: string;

    constructor(pasta: string) {
        this.raiz = resolve(pasta);
    }

    private caminho(chave: string) {
        // a chave é gerada aqui, mas valida de novo para nunca sair da pasta (path traversal)
        if (!CHAVE_VALIDA.test(chave)) throw new Error("Chave de armazenamento inválida");
        const completo = resolve(this.raiz, ...chave.split("/"));
        if (!completo.startsWith(this.raiz + sep)) throw new Error("Chave fora da pasta privada");
        return completo;
    }

    async salvar(conteudo: Buffer, extensao: string) {
        const agora = new Date();
        const chave = `${agora.getUTCFullYear()}/${String(agora.getUTCMonth() + 1).padStart(2, "0")}/${randomUUID()}.${extensao}`;
        const destino = this.caminho(chave);
        await mkdir(join(destino, ".."), { recursive: true });
        await writeFile(destino, conteudo, { mode: 0o600, flag: "wx" });
        return chave;
    }

    async ler(chave: string) {
        return readFile(this.caminho(chave));
    }

    /** Regrava um arquivo existente (usado só pelo script que cifra documentos antigos). */
    async substituir(chave: string, conteudo: Buffer) {
        await writeFile(this.caminho(chave), conteudo, { mode: 0o600 });
    }

    async remover(chave: string) {
        await rm(this.caminho(chave), { force: true });
    }
}
