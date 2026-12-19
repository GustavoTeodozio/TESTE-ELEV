import type { Kysely } from "kysely";

/**
 * quem_indicou: no cadastro pelo link geral da ELEV, a pessoa pode dizer quem passou o link (nome ou e-mail, texto livre).
 * Serve só para o admin escolher o indicador na aprovação: não liga a conta a ninguém sozinho.
 * Só cria a coluna, vazia para os cadastros que já existem.
 */
export async function up(db: Kysely<any>): Promise<void> {
    await db.schema.alterTable("solicitacoes_cadastro").addColumn("quem_indicou", "text").execute();
}

export async function down(db: Kysely<any>): Promise<void> {
    await db.schema.alterTable("solicitacoes_cadastro").dropColumn("quem_indicou").execute();
}
