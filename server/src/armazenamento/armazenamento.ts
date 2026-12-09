/**
 * Onde os arquivos privados (documentos de identificação) ficam guardados.
 * Hoje: disco local, fora de qualquer pasta pública. Depois: Supabase Storage
 * (bucket privado), implementando esta mesma interface.
 */
export interface Armazenamento {
    salvar(conteudo: Buffer, extensao: string): Promise<string>; // devolve a chave
    ler(chave: string): Promise<Buffer>;
    remover(chave: string): Promise<void>;
}
