import type { Kysely } from "kysely";

/**
 * Pedido de 23/12/2026: o admin confere quais contas estão sem o arquivo do documento com foto
 * e pede para a pessoa anexar de novo. usuarios.documento_pedido_em marca o pedido; volta a null quando ela envia.
 */
export async function up(db: Kysely<any>): Promise<void> {
    await db.schema.alterTable("usuarios").addColumn("documento_pedido_em", "text").execute();
}

export async function down(db: Kysely<any>): Promise<void> {
    await db.schema.alterTable("usuarios").dropColumn("documento_pedido_em").execute();
}
