import type { Kysely } from "kysely";

/**
 * trocar_senha (0 | 1): a conta entrou com a senha provisória mandada por e-mail na aprovação.
 * Enquanto for 1, a pessoa só consegue trocar a senha (o resto da API responde 403 "trocar_senha").
 * Só cria a coluna, com 0 para todas as contas que já existem.
 */
export async function up(db: Kysely<any>): Promise<void> {
    await db.schema.alterTable("usuarios").addColumn("trocar_senha", "integer", (c) => c.notNull().defaultTo(0)).execute();
}

export async function down(db: Kysely<any>): Promise<void> {
    await db.schema.alterTable("usuarios").dropColumn("trocar_senha").execute();
}
