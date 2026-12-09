import { type Kysely, sql } from "kysely";

/** Links de convite dos consultores, solicitações de cadastro pendentes e trilha de auditoria. */
export async function up(db: Kysely<any>): Promise<void> {
    await db.schema
        .createTable("convites")
        .addColumn("id", "text", (c) => c.primaryKey())
        .addColumn("codigo", "text", (c) => c.notNull().unique())
        .addColumn("consultor_id", "text", (c) => c.notNull().references("usuarios.id").onDelete("cascade"))
        .addColumn("tipo", "text", (c) => c.notNull())
        .addColumn("ativo", "integer", (c) => c.notNull().defaultTo(1))
        .addColumn("criado_em", "text", (c) => c.notNull())
        .addCheckConstraint("convites_tipo_valido", sql`tipo in ('consultor', 'investidor')`)
        .addUniqueConstraint("convites_um_por_tipo", ["consultor_id", "tipo"])
        .execute();

    await db.schema
        .createTable("solicitacoes_cadastro")
        .addColumn("id", "text", (c) => c.primaryKey())
        .addColumn("convite_id", "text", (c) => c.notNull().references("convites.id").onDelete("restrict"))
        .addColumn("indicador_id", "text", (c) => c.notNull().references("usuarios.id").onDelete("restrict"))
        .addColumn("perfil_solicitado", "text", (c) => c.notNull())
        .addColumn("nome", "text", (c) => c.notNull())
        .addColumn("cpf", "text", (c) => c.notNull())
        .addColumn("email", "text", (c) => c.notNull())
        .addColumn("data_nascimento", "text", (c) => c.notNull())
        .addColumn("logradouro", "text", (c) => c.notNull())
        .addColumn("numero", "text", (c) => c.notNull())
        .addColumn("complemento", "text")
        .addColumn("bairro", "text", (c) => c.notNull())
        .addColumn("cidade", "text", (c) => c.notNull())
        .addColumn("uf", "text", (c) => c.notNull())
        .addColumn("cep", "text", (c) => c.notNull())
        .addColumn("documento_id", "text", (c) => c.notNull().references("documentos.id").onDelete("restrict"))
        .addColumn("status", "text", (c) => c.notNull().defaultTo("pendente"))
        .addColumn("motivo_recusa", "text")
        .addColumn("usuario_id", "text", (c) => c.references("usuarios.id").onDelete("restrict"))
        .addColumn("analisado_por", "text", (c) => c.references("usuarios.id").onDelete("set null"))
        .addColumn("analisado_em", "text")
        .addColumn("criado_em", "text", (c) => c.notNull())
        .addCheckConstraint("solicitacoes_perfil_valido", sql`perfil_solicitado in ('consultor', 'usuario')`)
        .addCheckConstraint("solicitacoes_status_valido", sql`status in ('pendente', 'aprovada', 'recusada')`)
        .execute();
    await db.schema.createIndex("solicitacoes_status_idx").on("solicitacoes_cadastro").column("status").execute();
    await db.schema.createIndex("solicitacoes_cpf_idx").on("solicitacoes_cadastro").column("cpf").execute();
    await db.schema.createIndex("solicitacoes_email_idx").on("solicitacoes_cadastro").column("email").execute();
    // no máximo uma solicitação pendente por CPF e por e-mail (índices parciais: SQLite e Postgres)
    await db.schema.createIndex("solicitacoes_cpf_pendente_unico").on("solicitacoes_cadastro").column("cpf").unique().where(sql.ref("status"), "=", "pendente").execute();
    await db.schema.createIndex("solicitacoes_email_pendente_unico").on("solicitacoes_cadastro").column("email").unique().where(sql.ref("status"), "=", "pendente").execute();

    await db.schema
        .createTable("auditoria")
        .addColumn("id", "text", (c) => c.primaryKey())
        .addColumn("ator_id", "text", (c) => c.references("usuarios.id").onDelete("set null"))
        .addColumn("acao", "text", (c) => c.notNull())
        .addColumn("alvo_tipo", "text", (c) => c.notNull())
        .addColumn("alvo_id", "text", (c) => c.notNull())
        .addColumn("detalhes", "text")
        .addColumn("criado_em", "text", (c) => c.notNull())
        .execute();
    await db.schema.createIndex("auditoria_alvo_idx").on("auditoria").columns(["alvo_tipo", "alvo_id"]).execute();
}

export async function down(db: Kysely<any>): Promise<void> {
    await db.schema.dropTable("auditoria").execute();
    await db.schema.dropTable("solicitacoes_cadastro").execute();
    await db.schema.dropTable("convites").execute();
}
