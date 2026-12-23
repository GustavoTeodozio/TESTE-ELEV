import { type Kysely, sql } from "kysely";

/**
 * Pedido de 23/12/2026: carta fiança por aporte.
 * - O investidor pede a carta de um aporte com pagamento confirmado ("pendente").
 * - O administrador anexa o PDF emitido pela seguradora ("disponivel": a pessoa baixa) ou recusa com motivo ("recusada").
 * - Depois de recusada, a pessoa pode pedir de novo: fica uma linha por pedido.
 */
export async function up(db: Kysely<any>): Promise<void> {
    await db.schema
        .createTable("cartas_fianca")
        .addColumn("id", "text", (c) => c.primaryKey())
        .addColumn("aporte_id", "text", (c) => c.notNull().references("aportes_simulados.id").onDelete("restrict"))
        .addColumn("usuario_id", "text", (c) => c.notNull().references("usuarios.id").onDelete("restrict"))
        .addColumn("status", "text", (c) => c.notNull())
        .addColumn("solicitada_em", "text", (c) => c.notNull())
        .addColumn("documento_id", "text", (c) => c.references("documentos.id").onDelete("restrict"))
        .addColumn("motivo_recusa", "text")
        .addColumn("analisada_por", "text", (c) => c.references("usuarios.id").onDelete("restrict"))
        .addColumn("analisada_em", "text")
        .addCheckConstraint("cartas_fianca_status_valido", sql`status in ('pendente', 'disponivel', 'recusada')`)
        .execute();
    await db.schema.createIndex("cartas_fianca_aporte_idx").on("cartas_fianca").column("aporte_id").execute();
    await db.schema.createIndex("cartas_fianca_usuario_idx").on("cartas_fianca").column("usuario_id").execute();
    await db.schema.createIndex("cartas_fianca_status_idx").on("cartas_fianca").column("status").execute();
}

export async function down(db: Kysely<any>): Promise<void> {
    await db.schema.dropTable("cartas_fianca").execute();
}
