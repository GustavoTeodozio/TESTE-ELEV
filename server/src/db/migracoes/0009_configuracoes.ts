import { type Kysely, sql } from "kysely";

/**
 * Configurações da conta:
 * - usuarios.celular (WhatsApp, só dígitos) e chave_pix_preferida (cpf | email: a chave que o saque já traz marcada);
 * - sessoes.aparelho (navegador · sistema, lido do User-Agent no login) e ultimo_uso_em, para "Aparelhos conectados";
 * - preferencias_notificacao: o que a pessoa quer receber (uma linha por conta, criada na primeira gravação);
 * - pedidos_titular: pedidos LGPD de encerramento de conta e de revogação de consentimento, para o admin tratar.
 */
export async function up(db: Kysely<any>): Promise<void> {
    await db.schema.alterTable("usuarios").addColumn("celular", "text").execute();
    await db.schema.alterTable("usuarios").addColumn("chave_pix_preferida", "text").execute();
    await db.schema.alterTable("sessoes").addColumn("aparelho", "text").execute();
    await db.schema.alterTable("sessoes").addColumn("ultimo_uso_em", "text").execute();

    await db.schema
        .createTable("preferencias_notificacao")
        .addColumn("usuario_id", "text", (c) => c.primaryKey().references("usuarios.id").onDelete("cascade"))
        .addColumn("credito_rendimento", "integer", (c) => c.notNull())
        .addColumn("saque_pago", "integer", (c) => c.notNull())
        .addColumn("vencimento_contrato", "integer", (c) => c.notNull())
        .addColumn("novo_indicado", "integer", (c) => c.notNull())
        .addColumn("novidades", "integer", (c) => c.notNull())
        .addColumn("por_email", "integer", (c) => c.notNull())
        .addColumn("por_whatsapp", "integer", (c) => c.notNull())
        .addColumn("atualizado_em", "text", (c) => c.notNull())
        .execute();

    await db.schema
        .createTable("pedidos_titular")
        .addColumn("id", "text", (c) => c.primaryKey())
        .addColumn("usuario_id", "text", (c) => c.notNull().references("usuarios.id").onDelete("restrict"))
        .addColumn("tipo", "text", (c) => c.notNull())
        .addColumn("status", "text", (c) => c.notNull())
        .addColumn("criado_em", "text", (c) => c.notNull())
        .addColumn("concluido_em", "text")
        .addCheckConstraint("pedidos_titular_tipo_valido", sql`tipo in ('encerramento', 'revogacao')`)
        .addCheckConstraint("pedidos_titular_status_valido", sql`status in ('pendente', 'concluido', 'cancelado')`)
        .execute();
    await db.schema.createIndex("pedidos_titular_usuario_idx").on("pedidos_titular").column("usuario_id").execute();
}

export async function down(db: Kysely<any>): Promise<void> {
    await db.schema.dropTable("pedidos_titular").execute();
    await db.schema.dropTable("preferencias_notificacao").execute();
    await db.schema.alterTable("sessoes").dropColumn("ultimo_uso_em").execute();
    await db.schema.alterTable("sessoes").dropColumn("aparelho").execute();
    await db.schema.alterTable("usuarios").dropColumn("chave_pix_preferida").execute();
    await db.schema.alterTable("usuarios").dropColumn("celular").execute();
}
