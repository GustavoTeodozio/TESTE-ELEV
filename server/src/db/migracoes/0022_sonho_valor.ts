import type { Kysely } from "kysely";

/** Pedido de 30/12/2026: a barra do sonho mostra quanto do valor dele já foi aportado. null = ainda não disse quanto custa. */
export async function up(db: Kysely<any>): Promise<void> {
    await db.schema.alterTable("usuarios").addColumn("sonho_valor_centavos", "integer").execute();
}

export async function down(db: Kysely<any>): Promise<void> {
    await db.schema.alterTable("usuarios").dropColumn("sonho_valor_centavos").execute();
}
