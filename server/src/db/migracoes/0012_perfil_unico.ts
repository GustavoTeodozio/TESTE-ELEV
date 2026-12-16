import type { Kysely } from "kysely";

/**
 * Perfil único: toda conta que não é administrador investe e indica (link de indicação e Minha equipe).
 * - Os consultores passam para o perfil "usuario", o mesmo dos investidores. O valor "consultor" deixa de ser usado
 *   (a regra da tabela ainda o aceita: no SQLite, mudar a regra exigiria recriar a tabela de contas).
 * - comissao_liberada (0 | 1): a comissão só entra no saldo de quem o administrador liberou.
 *   Quem era consultor já entra liberado.
 * - Os cadastros em análise que pediam "consultor" passam a "usuario".
 */
export async function up(db: Kysely<any>): Promise<void> {
    await db.schema.alterTable("usuarios").addColumn("comissao_liberada", "integer", (c) => c.notNull().defaultTo(0)).execute();
    await db.updateTable("usuarios").set({ comissao_liberada: 1 }).where("perfil", "=", "consultor").execute();
    await db.updateTable("usuarios").set({ perfil: "usuario" }).where("perfil", "=", "consultor").execute();
    await db.updateTable("solicitacoes_cadastro").set({ perfil_solicitado: "usuario" }).where("perfil_solicitado", "=", "consultor").execute();
}

export async function down(): Promise<void> {
    throw new Error("0012 não tem volta automática: depois da troca não dá para saber quem era consultor e quem era investidor.");
}
