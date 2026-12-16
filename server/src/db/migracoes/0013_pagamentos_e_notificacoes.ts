import type { Kysely } from "kysely";

/**
 * Pagamento online do aporte (InfinitePay) e notificações do sino.
 * - pagamentos: cada link de pagamento criado para um aporte (um aporte pode ter vários: um novo quando o anterior vence).
 *   status "aberto" até a InfinitePay confirmar o pagamento ("pago"). Guarda o comprovante, o método e o valor pago.
 * - notificacoes: avisos que a pessoa vê no sino ("Pagamento confirmado", "Fulano pagou R$ X").
 * Só cria tabelas: nada muda nos dados que já existem.
 */
export async function up(db: Kysely<any>): Promise<void> {
    await db.schema
        .createTable("pagamentos")
        .addColumn("id", "text", (c) => c.primaryKey())
        .addColumn("aporte_id", "text", (c) => c.notNull().references("aportes_simulados.id"))
        .addColumn("provedor", "text", (c) => c.notNull())
        .addColumn("slug", "text", (c) => c.notNull().unique())
        .addColumn("url", "text", (c) => c.notNull())
        .addColumn("valor_centavos", "integer", (c) => c.notNull())
        .addColumn("valido_ate", "text", (c) => c.notNull())
        .addColumn("status", "text", (c) => c.notNull().defaultTo("aberto"))
        .addColumn("transacao_nsu", "text")
        .addColumn("metodo", "text")
        .addColumn("valor_pago_centavos", "integer")
        .addColumn("comprovante_url", "text")
        .addColumn("pago_em", "text")
        .addColumn("criado_em", "text", (c) => c.notNull())
        .execute();
    await db.schema.createIndex("pagamentos_aporte_idx").on("pagamentos").column("aporte_id").execute();

    await db.schema
        .createTable("notificacoes")
        .addColumn("id", "text", (c) => c.primaryKey())
        .addColumn("usuario_id", "text", (c) => c.notNull().references("usuarios.id"))
        .addColumn("tipo", "text", (c) => c.notNull())
        .addColumn("titulo", "text", (c) => c.notNull())
        .addColumn("texto", "text", (c) => c.notNull())
        .addColumn("link", "text")
        .addColumn("criado_em", "text", (c) => c.notNull())
        .addColumn("lida_em", "text")
        .execute();
    await db.schema.createIndex("notificacoes_usuario_idx").on("notificacoes").columns(["usuario_id", "criado_em"]).execute();
}

export async function down(db: Kysely<any>): Promise<void> {
    await db.schema.dropTable("notificacoes").execute();
    await db.schema.dropTable("pagamentos").execute();
}
