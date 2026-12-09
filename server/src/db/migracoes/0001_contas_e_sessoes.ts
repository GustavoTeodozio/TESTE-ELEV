import { type Kysely, sql } from "kysely";

/** Contas (com perfil e indicador), documentos de identificação, sessões de login e links de definição de senha. */
export async function up(db: Kysely<any>): Promise<void> {
    await db.schema
        .createTable("documentos")
        .addColumn("id", "text", (c) => c.primaryKey())
        .addColumn("chave_armazenamento", "text", (c) => c.notNull().unique())
        .addColumn("nome_original", "text", (c) => c.notNull())
        .addColumn("tipo_mime", "text", (c) => c.notNull())
        .addColumn("tamanho_bytes", "integer", (c) => c.notNull())
        .addColumn("sha256", "text", (c) => c.notNull())
        .addColumn("enviado_em", "text", (c) => c.notNull())
        .execute();

    await db.schema
        .createTable("usuarios")
        .addColumn("id", "text", (c) => c.primaryKey())
        .addColumn("nome", "text", (c) => c.notNull())
        .addColumn("cpf", "text", (c) => c.unique())
        .addColumn("email", "text", (c) => c.notNull().unique())
        .addColumn("data_nascimento", "text")
        .addColumn("logradouro", "text")
        .addColumn("numero", "text")
        .addColumn("complemento", "text")
        .addColumn("bairro", "text")
        .addColumn("cidade", "text")
        .addColumn("uf", "text")
        .addColumn("cep", "text")
        .addColumn("perfil", "text", (c) => c.notNull())
        .addColumn("status", "text", (c) => c.notNull().defaultTo("ativo"))
        .addColumn("indicador_id", "text", (c) => c.references("usuarios.id").onDelete("restrict"))
        .addColumn("senha_hash", "text")
        .addColumn("documento_id", "text", (c) => c.references("documentos.id").onDelete("restrict"))
        .addColumn("origem", "text", (c) => c.notNull())
        .addColumn("criado_em", "text", (c) => c.notNull())
        .addColumn("atualizado_em", "text", (c) => c.notNull())
        .addCheckConstraint("usuarios_perfil_valido", sql`perfil in ('admin', 'consultor', 'usuario')`)
        .addCheckConstraint("usuarios_status_valido", sql`status in ('ativo', 'inativo')`)
        .addCheckConstraint("usuarios_sem_autoindicacao", sql`indicador_id is null or indicador_id <> id`)
        .execute();
    await db.schema.createIndex("usuarios_indicador_idx").on("usuarios").column("indicador_id").execute();
    await db.schema.createIndex("usuarios_perfil_idx").on("usuarios").column("perfil").execute();

    await db.schema
        .createTable("sessoes")
        .addColumn("id", "text", (c) => c.primaryKey())
        .addColumn("usuario_id", "text", (c) => c.notNull().references("usuarios.id").onDelete("cascade"))
        .addColumn("token_hash", "text", (c) => c.notNull().unique())
        .addColumn("expira_em", "text", (c) => c.notNull())
        .addColumn("criado_em", "text", (c) => c.notNull())
        .execute();
    await db.schema.createIndex("sessoes_usuario_idx").on("sessoes").column("usuario_id").execute();

    await db.schema
        .createTable("tokens_senha")
        .addColumn("id", "text", (c) => c.primaryKey())
        .addColumn("usuario_id", "text", (c) => c.notNull().references("usuarios.id").onDelete("cascade"))
        .addColumn("token_hash", "text", (c) => c.notNull().unique())
        .addColumn("expira_em", "text", (c) => c.notNull())
        .addColumn("usado_em", "text")
        .addColumn("criado_em", "text", (c) => c.notNull())
        .execute();
}

export async function down(db: Kysely<any>): Promise<void> {
    await db.schema.dropTable("tokens_senha").execute();
    await db.schema.dropTable("sessoes").execute();
    await db.schema.dropTable("usuarios").execute();
    await db.schema.dropTable("documentos").execute();
}
