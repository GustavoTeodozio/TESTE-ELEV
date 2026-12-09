import { type Kysely, sql } from "kysely";

/**
 * Links gerais da ELEV separados por público: um para consultores e outro para investidores
 * (ex.: um grupo de WhatsApp de cada). O link geral que já existia vira o de investidor.
 * Um link por tipo: renovar troca o código da mesma linha.
 */
const sqlTipo = sql`tipo in ('consultor', 'investidor')`;

export async function up(db: Kysely<any>): Promise<void> {
    await db.schema
        .alterTable("convites_gerais")
        .addColumn("tipo", "text", (c) => c.notNull().defaultTo("investidor").check(sqlTipo))
        .execute();
    await db.schema.createIndex("convites_gerais_tipo_unico").on("convites_gerais").column("tipo").unique().execute();
}

export async function down(): Promise<void> {
    throw new Error("0006 não tem volta automática.");
}
