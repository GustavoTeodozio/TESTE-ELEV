import { type Kysely, PostgresAdapter, sql } from "kysely";

/**
 * Pedido de 23/12/2026:
 * - A pessoa cadastra a própria chave Pix (CPF, CNPJ, e-mail, celular ou aleatória): usuarios.chave_pix_tipo e chave_pix.
 * - O saque guarda a chave usada (agora de qualquer um desses tipos) e a taxa cobrada (saques.taxa_centavos).
 *   Saques antigos ficam com taxa 0.
 */
const CHECAGEM_CHAVE = sql`chave_pix_tipo in ('cpf', 'cnpj', 'email', 'celular', 'aleatoria')`;

export async function up(db: Kysely<any>): Promise<void> {
    await db.schema.alterTable("usuarios").addColumn("chave_pix_tipo", "text").execute();
    await db.schema.alterTable("usuarios").addColumn("chave_pix", "text").execute();

    if (db.getExecutor().adapter instanceof PostgresAdapter) {
        await sql`alter table saques drop constraint saques_chave_valida`.execute(db);
        await sql`alter table saques add constraint saques_chave_valida check (${CHECAGEM_CHAVE})`.execute(db);
        await db.schema.alterTable("saques").addColumn("taxa_centavos", "integer", (c) => c.notNull().defaultTo(0)).execute();
        return;
    }

    // SQLite não troca CHECK com ALTER: recria a tabela com os mesmos dados (nada aponta para saques)
    await db.schema
        .createTable("saques_novo")
        .addColumn("id", "text", (c) => c.primaryKey())
        .addColumn("usuario_id", "text", (c) => c.notNull().references("usuarios.id").onDelete("restrict"))
        .addColumn("tipo", "text", (c) => c.notNull())
        .addColumn("valor_centavos", "integer", (c) => c.notNull())
        .addColumn("chave_pix_tipo", "text", (c) => c.notNull())
        .addColumn("chave_pix", "text", (c) => c.notNull())
        .addColumn("status", "text", (c) => c.notNull())
        .addColumn("motivo_recusa", "text")
        .addColumn("criado_em", "text", (c) => c.notNull())
        .addColumn("analisado_por", "text", (c) => c.references("usuarios.id").onDelete("restrict"))
        .addColumn("analisado_em", "text")
        .addColumn("pago_em", "text")
        .addColumn("taxa_centavos", "integer", (c) => c.notNull().defaultTo(0))
        .addCheckConstraint("saques_valor_positivo", sql`valor_centavos > 0`)
        .addCheckConstraint("saques_tipo_valido", sql`tipo in ('rendimento', 'vencimento', 'comissao')`)
        .addCheckConstraint("saques_status_valido", sql`status in ('pendente', 'aprovado', 'pago', 'recusado')`)
        .addCheckConstraint("saques_chave_valida", CHECAGEM_CHAVE)
        .execute();
    await sql`insert into saques_novo (id, usuario_id, tipo, valor_centavos, chave_pix_tipo, chave_pix, status, motivo_recusa, criado_em, analisado_por, analisado_em, pago_em, taxa_centavos)
        select id, usuario_id, tipo, valor_centavos, chave_pix_tipo, chave_pix, status, motivo_recusa, criado_em, analisado_por, analisado_em, pago_em, 0 from saques`.execute(db);
    await db.schema.dropTable("saques").execute();
    await db.schema.alterTable("saques_novo").renameTo("saques").execute();
    await db.schema.createIndex("saques_usuario_idx").on("saques").column("usuario_id").execute();
    await db.schema.createIndex("saques_status_idx").on("saques").column("status").execute();
}

export async function down(): Promise<void> {
    throw new Error("0018 não tem volta automática: saques novos podem usar chaves CNPJ, celular ou aleatória.");
}
