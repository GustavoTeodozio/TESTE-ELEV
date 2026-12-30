import type { Kysely } from "kysely";

/** Pedido de 30/12/2026: a pergunta do sonho também no cadastro. Fica na solicitação e vai para a conta na aprovação. null = não respondeu. */
export async function up(db: Kysely<any>): Promise<void> {
    await db.schema.alterTable("solicitacoes_cadastro").addColumn("sonho", "text").execute();
    await db.schema.alterTable("solicitacoes_cadastro").addColumn("sonho_valor_centavos", "integer").execute();
}

export async function down(db: Kysely<any>): Promise<void> {
    await db.schema.alterTable("solicitacoes_cadastro").dropColumn("sonho_valor_centavos").execute();
    await db.schema.alterTable("solicitacoes_cadastro").dropColumn("sonho").execute();
}
