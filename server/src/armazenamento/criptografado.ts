import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import type { Armazenamento } from "./armazenamento";

const MAGICO = Buffer.from("ELV1"); // formato: ELV1 | iv (12) | tag (16) | conteúdo cifrado
const TAM_IV = 12;
const TAM_TAG = 16;

/**
 * Cifra os arquivos antes de entregá-los ao armazenamento (disco hoje, Supabase Storage depois):
 * AES-256-GCM, com IV aleatório por arquivo. O GCM também detecta qualquer alteração no arquivo guardado.
 * Quem tiver acesso só ao disco/bucket não consegue ler os documentos sem a chave (que fica no ambiente da API).
 */
export class ArmazenamentoCriptografado implements Armazenamento {
    constructor(
        private readonly interno: Armazenamento,
        private readonly chave: Buffer,
    ) {
        if (chave.length !== 32) throw new Error("A chave de documentos precisa ter 32 bytes.");
    }

    static cifrar(chave: Buffer, conteudo: Buffer) {
        const iv = randomBytes(TAM_IV);
        const cifra = createCipheriv("aes-256-gcm", chave, iv);
        const corpo = Buffer.concat([cifra.update(conteudo), cifra.final()]);
        return Buffer.concat([MAGICO, iv, cifra.getAuthTag(), corpo]);
    }

    static estaCifrado(dados: Buffer) {
        return dados.length >= MAGICO.length + TAM_IV + TAM_TAG && dados.subarray(0, MAGICO.length).equals(MAGICO);
    }

    static decifrar(chave: Buffer, dados: Buffer) {
        if (!ArmazenamentoCriptografado.estaCifrado(dados)) throw new Error("Arquivo sem o formato cifrado esperado.");
        const iv = dados.subarray(MAGICO.length, MAGICO.length + TAM_IV);
        const tag = dados.subarray(MAGICO.length + TAM_IV, MAGICO.length + TAM_IV + TAM_TAG);
        const decifra = createDecipheriv("aes-256-gcm", chave, iv);
        decifra.setAuthTag(tag);
        return Buffer.concat([decifra.update(dados.subarray(MAGICO.length + TAM_IV + TAM_TAG)), decifra.final()]);
    }

    salvar(conteudo: Buffer, extensao: string) {
        return this.interno.salvar(ArmazenamentoCriptografado.cifrar(this.chave, conteudo), extensao);
    }

    async ler(chave: string) {
        return ArmazenamentoCriptografado.decifrar(this.chave, await this.interno.ler(chave));
    }

    remover(chave: string) {
        return this.interno.remover(chave);
    }
}
