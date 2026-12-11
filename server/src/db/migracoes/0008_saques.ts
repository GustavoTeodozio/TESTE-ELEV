import { type Kysely, sql } from "kysely";

/**
 * Pedidos de saque (modo de simulação: nenhum Pix é enviado de verdade).
 * - O investidor pede; o valor sai do disponível na hora (o disponível desconta todo pedido não recusado).
 * - O administrador aprova, marca como pago ou recusa (com motivo).
 * - chave_pix é o retrato da chave no momento do pedido, sempre em nome do titular (CPF ou e-mail da conta).
 */
export async function up(db: Kysely<any>): Promise<void> {
    await db.schema
        .createTable("saques")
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
        .addCheckConstraint("saques_valor_positivo", sql`valor_centavos > 0`)
        .addCheckConstraint("saques_tipo_valido", sql`tipo in ('rendimento', 'vencimento', 'comissao')`)
        .addCheckConstraint("saques_status_valido", sql`status in ('pendente', 'aprovado', 'pago', 'recusado')`)
        .addCheckConstraint("saques_chave_valida", sql`chave_pix_tipo in ('cpf', 'email')`)
        .execute();
    await db.schema.createIndex("saques_usuario_idx").on("saques").column("usuario_id").execute();
    await db.schema.createIndex("saques_status_idx").on("saques").column("status").execute();
}

export async function down(db: Kysely<any>): Promise<void> {
    await db.schema.dropTable("saques").execute();
}
