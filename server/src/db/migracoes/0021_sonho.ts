import type { Kysely } from "kysely";

/** Pedido de 29/12/2026: a pessoa responde qual é o sonho dela (carro, moto, imóvel ou patrimônio); null = ainda não respondeu. */
export async function up(db: Kysely<any>): Promise<void> {
    await db.schema.alterTable("usuarios").addColumn("sonho", "text").execute();
}

export async function down(db: Kysely<any>): Promise<void> {
    await db.schema.alterTable("usuarios").dropColumn("sonho").execute();
}
