import { type Kysely, sql } from "kysely";

/**
 * Lotes da carteira coletiva (o que o investidor vê no cartão "Carteira").
 * - Um lote por tipo de ativo e ciclo (mês): código "LOTE AU 1226" = ouro, ciclo 12/2026.
 * - Os lotes abertos de um ciclo somam 100% (percentual em pontos-base: 30% = 3000); a regra fica no serviço.
 * - Fechar um lote o tira da carteira mostrada ao investidor.
 */
export async function up(db: Kysely<any>): Promise<void> {
    await db.schema
        .createTable("lotes")
        .addColumn("id", "text", (c) => c.primaryKey())
        .addColumn("tipo", "text", (c) => c.notNull())
        .addColumn("ciclo", "text", (c) => c.notNull())
        .addColumn("codigo", "text", (c) => c.notNull())
        .addColumn("descricao", "text")
        .addColumn("percentual_bps", "integer", (c) => c.notNull())
        .addColumn("status", "text", (c) => c.notNull())
        .addColumn("criado_por", "text", (c) => c.references("usuarios.id").onDelete("set null"))
        .addColumn("criado_em", "text", (c) => c.notNull())
        .addColumn("atualizado_em", "text", (c) => c.notNull())
        .addUniqueConstraint("lotes_tipo_ciclo_unico", ["tipo", "ciclo"])
        .addCheckConstraint("lotes_tipo_valido", sql`tipo in ('AU', 'AUTO', 'MOBI', 'IMB')`)
        .addCheckConstraint("lotes_status_valido", sql`status in ('aberto', 'fechado')`)
        .addCheckConstraint("lotes_percentual_valido", sql`percentual_bps between 0 and 10000`)
        .execute();
    await db.schema.createIndex("lotes_ciclo_idx").on("lotes").column("ciclo").execute();
}

export async function down(db: Kysely<any>): Promise<void> {
    await db.schema.dropTable("lotes").execute();
}
