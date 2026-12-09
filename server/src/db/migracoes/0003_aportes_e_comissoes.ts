import { type Kysely, sql } from "kysely";

/**
 * Aportes simulados e o retrato das comissões calculadas em cada um.
 * As taxas e os beneficiários ficam gravados por linha: mudar o plano depois não altera o histórico.
 */
export async function up(db: Kysely<any>): Promise<void> {
    await db.schema
        .createTable("aportes_simulados")
        .addColumn("id", "text", (c) => c.primaryKey())
        .addColumn("investidor_id", "text", (c) => c.notNull().references("usuarios.id").onDelete("restrict"))
        .addColumn("captador_id", "text", (c) => c.notNull().references("usuarios.id").onDelete("restrict"))
        .addColumn("plano", "text", (c) => c.notNull())
        .addColumn("principal_centavos", "integer", (c) => c.notNull())
        .addColumn("data_aporte", "text", (c) => c.notNull())
        .addColumn("vencimento", "text", (c) => c.notNull())
        .addColumn("prazo_meses", "integer", (c) => c.notNull())
        .addColumn("taxa_investidor_mes_bps", "integer", (c) => c.notNull())
        .addColumn("rendimento_total_centavos", "integer", (c) => c.notNull())
        .addColumn("criado_por", "text", (c) => c.notNull().references("usuarios.id").onDelete("restrict"))
        .addColumn("criado_em", "text", (c) => c.notNull())
        .addCheckConstraint("aportes_principal_positivo", sql`principal_centavos > 0`)
        .execute();
    await db.schema.createIndex("aportes_investidor_idx").on("aportes_simulados").column("investidor_id").execute();
    await db.schema.createIndex("aportes_captador_idx").on("aportes_simulados").column("captador_id").execute();

    await db.schema
        .createTable("comissoes_simuladas")
        .addColumn("id", "text", (c) => c.primaryKey())
        .addColumn("aporte_id", "text", (c) => c.notNull().references("aportes_simulados.id").onDelete("cascade"))
        .addColumn("beneficiario_id", "text", (c) => c.notNull().references("usuarios.id").onDelete("restrict"))
        .addColumn("beneficiario_nome", "text", (c) => c.notNull())
        .addColumn("posicao", "text", (c) => c.notNull())
        .addColumn("taxa_unica_bps", "integer", (c) => c.notNull())
        .addColumn("taxa_mensal_bps", "integer", (c) => c.notNull())
        .addColumn("meses", "integer", (c) => c.notNull())
        .addColumn("parcela_inicial_centavos", "integer", (c) => c.notNull())
        .addColumn("parcela_mensal_centavos", "integer", (c) => c.notNull())
        .addColumn("total_centavos", "integer", (c) => c.notNull())
        .addCheckConstraint("comissoes_posicao_valida", sql`posicao in ('captador', 'ascendente_1', 'ascendente_2')`)
        .addUniqueConstraint("comissoes_uma_por_posicao", ["aporte_id", "posicao"])
        .execute();
    await db.schema.createIndex("comissoes_beneficiario_idx").on("comissoes_simuladas").column("beneficiario_id").execute();
}

export async function down(db: Kysely<any>): Promise<void> {
    await db.schema.dropTable("comissoes_simuladas").execute();
    await db.schema.dropTable("aportes_simulados").execute();
}
