import type { Kysely } from "kysely";

/**
 * cadastros_barrados: formulário de convite que não virou solicitação porque o CPF ou o e-mail já tinham conta
 * ou cadastro em análise. A pessoa recebe o aviso na tela; o admin vê a lista em Cadastros › Barrados.
 * Só cria a tabela (nenhum dado existente muda).
 */
export async function up(db: Kysely<any>): Promise<void> {
    await db.schema
        .createTable("cadastros_barrados")
        .addColumn("id", "text", (c) => c.primaryKey())
        .addColumn("nome", "text", (c) => c.notNull())
        .addColumn("cpf", "text", (c) => c.notNull())
        .addColumn("email", "text", (c) => c.notNull())
        .addColumn("motivo", "text", (c) => c.notNull())
        .addColumn("convite_id", "text")
        .addColumn("convite_geral_id", "text")
        .addColumn("indicador_id", "text")
        .addColumn("criado_em", "text", (c) => c.notNull())
        .execute();
    await db.schema.createIndex("cadastros_barrados_criado_em").on("cadastros_barrados").column("criado_em").execute();
}

export async function down(db: Kysely<any>): Promise<void> {
    await db.schema.dropTable("cadastros_barrados").execute();
}
