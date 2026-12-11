import type { Kysely } from "kysely";

/**
 * Contrato por aporte e confirmação do pagamento:
 * - status: "aguardando_pagamento" (registrado pelo investidor, ainda sem o dinheiro) ou "ativo" (pagamento
 *   confirmado pelo administrador: rende, conta no saldo e gera comissão). Aportes já existentes ficam ativos.
 * - pagamento_confirmado_em / _por: quem confirmou e quando.
 * - contrato_assinado_id: o PDF do contrato assinado, anexado pelo administrador (tabela documentos).
 */
export async function up(db: Kysely<any>): Promise<void> {
    await db.schema.alterTable("aportes_simulados").addColumn("status", "text", (c) => c.notNull().defaultTo("ativo")).execute();
    await db.schema.alterTable("aportes_simulados").addColumn("pagamento_confirmado_em", "text").execute();
    await db.schema.alterTable("aportes_simulados").addColumn("pagamento_confirmado_por", "text").execute();
    await db.schema.alterTable("aportes_simulados").addColumn("contrato_assinado_id", "text").execute();
    await db.schema.alterTable("aportes_simulados").addColumn("contrato_assinado_em", "text").execute();
    await db.schema.createIndex("aportes_status_idx").on("aportes_simulados").column("status").execute();
}

export async function down(db: Kysely<any>): Promise<void> {
    await db.schema.dropIndex("aportes_status_idx").execute();
    for (const c of ["contrato_assinado_em", "contrato_assinado_id", "pagamento_confirmado_por", "pagamento_confirmado_em", "status"]) {
        await db.schema.alterTable("aportes_simulados").dropColumn(c).execute();
    }
}
