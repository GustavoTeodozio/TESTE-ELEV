import { type Kysely, sql } from "kysely";

/**
 * Segurança do cadastro:
 * - limites de tentativas no banco (vale para várias instâncias da API);
 * - consentimento LGPD registrado na solicitação e na conta;
 * - convites com validade e renovação (o código antigo deixa de existir).
 */
export async function up(db: Kysely<any>): Promise<void> {
    await db.schema
        .createTable("limites_tentativas")
        .addColumn("chave", "text", (c) => c.primaryKey())
        .addColumn("contagem", "integer", (c) => c.notNull())
        .addColumn("janela_fim", "text", (c) => c.notNull())
        .execute();
    await db.schema.createIndex("limites_janela_idx").on("limites_tentativas").column("janela_fim").execute();

    for (const tabela of ["solicitacoes_cadastro", "usuarios"]) {
        await db.schema.alterTable(tabela).addColumn("consentimento_versao", "text").execute();
        await db.schema.alterTable(tabela).addColumn("consentimento_em", "text").execute();
        await db.schema.alterTable(tabela).addColumn("consentimento_origem", "text").execute(); // titular | declarado_admin
    }
    await db.schema.alterTable("solicitacoes_cadastro").addColumn("consentimento_ip", "text").execute();
    await db.schema.alterTable("solicitacoes_cadastro").addColumn("consentimento_user_agent", "text").execute();

    await db.schema.alterTable("convites").addColumn("expira_em", "text").execute();
    await db.schema.alterTable("convites").addColumn("renovado_em", "text").execute();
    // convites já existentes passam a valer 30 dias a partir de agora
    await sql`update convites set expira_em = ${new Date(Date.now() + 30 * 86_400_000).toISOString()} where expira_em is null`.execute(db);
}

export async function down(db: Kysely<any>): Promise<void> {
    await db.schema.dropTable("limites_tentativas").execute();
    for (const [tabela, colunas] of [
        ["convites", ["expira_em", "renovado_em"]],
        ["solicitacoes_cadastro", ["consentimento_versao", "consentimento_em", "consentimento_origem", "consentimento_ip", "consentimento_user_agent"]],
        ["usuarios", ["consentimento_versao", "consentimento_em", "consentimento_origem"]],
    ] as const) {
        for (const c of colunas) await db.schema.alterTable(tabela).dropColumn(c).execute();
    }
}
