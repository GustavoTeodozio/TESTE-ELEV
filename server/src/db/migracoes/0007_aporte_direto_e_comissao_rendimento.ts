import { type Kysely, PostgresAdapter, sql } from "kysely";

/**
 * - Aporte sem captador: investidor que veio direto pela ELEV (sem consultor) investe sem gerar comissões.
 *   aportes_simulados.captador_id deixa de ser obrigatório.
 * - Comissão sobre o rendimento (Modelo B): cada linha guarda o % do rendimento mensal do investidor
 *   (null nas comissões antigas do Modelo A, calculadas sobre o principal).
 *
 * Aportes e comissões já gravados não mudam.
 */
export async function up(db: Kysely<any>): Promise<void> {
    await db.schema.alterTable("comissoes_simuladas").addColumn("percentual_rendimento_bps", "integer").execute();

    if (db.getExecutor().adapter instanceof PostgresAdapter) {
        await sql`alter table aportes_simulados alter column captador_id drop not null`.execute(db);
        return;
    }

    // SQLite não remove NOT NULL com ALTER: recria a tabela com os mesmos dados.
    // comissoes_simuladas aponta para aportes_simulados (ON DELETE CASCADE): é guardada antes e recriada depois,
    // para o DROP não apagar as comissões.
    await sql`create table comissoes_copia as select * from comissoes_simuladas`.execute(db);
    await db.schema.dropTable("comissoes_simuladas").execute();

    await db.schema
        .createTable("aportes_novo")
        .addColumn("id", "text", (c) => c.primaryKey())
        .addColumn("investidor_id", "text", (c) => c.notNull().references("usuarios.id").onDelete("restrict"))
        .addColumn("captador_id", "text", (c) => c.references("usuarios.id").onDelete("restrict"))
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
    await sql`insert into aportes_novo select * from aportes_simulados`.execute(db);
    await db.schema.dropTable("aportes_simulados").execute();
    await db.schema.alterTable("aportes_novo").renameTo("aportes_simulados").execute();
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
        .addColumn("percentual_rendimento_bps", "integer")
        .addCheckConstraint("comissoes_posicao_valida", sql`posicao in ('captador', 'ascendente_1', 'ascendente_2')`)
        .addUniqueConstraint("comissoes_uma_por_posicao", ["aporte_id", "posicao"])
        .execute();
    await sql`insert into comissoes_simuladas select * from comissoes_copia`.execute(db);
    await db.schema.dropTable("comissoes_copia").execute();
    await db.schema.createIndex("comissoes_beneficiario_idx").on("comissoes_simuladas").column("beneficiario_id").execute();
}

export async function down(): Promise<void> {
    throw new Error("0007 não tem volta automática: aportes diretos da ELEV não têm captador.");
}
