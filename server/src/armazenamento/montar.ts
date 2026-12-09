import type { Config } from "../config";
import { Clamd, semAntivirus } from "./antivirus";
import { chaveDosDocumentos } from "./chave";
import { ArmazenamentoCriptografado } from "./criptografado";
import { DiscoPrivado } from "./disco-privado";

/** Armazenamento de documentos (cifrado) e antivírus, a partir da configuração. Ponto único de troca para o Supabase. */
export const montarArquivos = (config: Config, pasta = config.STORAGE_DIR) => ({
    armazenamento: new ArmazenamentoCriptografado(new DiscoPrivado(pasta), chaveDosDocumentos(config)),
    antivirus: config.CLAMAV_HOST ? new Clamd(config.CLAMAV_HOST, config.CLAMAV_PORT) : semAntivirus,
});
