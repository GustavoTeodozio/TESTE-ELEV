import { type Kysely, sql } from "kysely";

const COLUNAS_COPIADAS = [
    "id", "convite_id", "indicador_id", "perfil_solicitado", "nome", "cpf", "email", "data_nascimento", "logradouro", "numero",
    "complemento", "bairro", "cidade", "uf", "cep", "documento_id", "status", "motivo_recusa", "usuario_id", "analisado_por",
    "analisado_em", "criado_em", "consentimento_versao", "consentimento_em", "consentimento_origem", "consentimento_ip", "consentimento_user_agent",
];

/**
 * Link geral da ELEV (do administrador, sem consultor indicador):
 * - tabela convites_gerais;
 * - solicitações passam a aceitar origem "link geral": convite_id e indicador_id viram opcionais
 *   (o indicador é escolhido pelo admin na aprovação). O SQLite não remove NOT NULL com ALTER,
 *   então a tabela é recriada com os mesmos dados (nenhuma outra tabela aponta para ela).
 */
export async function up(db: Kysely<any>): Promise<void> {
    await db.schema
        .createTable("convites_gerais")
        .addColumn("id", "text", (c) => c.primaryKey())
        .addColumn("codigo", "text", (c) => c.notNull().unique())
        .addColumn("ativo", "integer", (c) => c.notNull().defaultTo(1))
        .addColumn("criado_em", "text", (c) => c.notNull())
        .addColumn("expira_em", "text", (c) => c.notNull())
        .addColumn("renovado_em", "text")
        .addColumn("criado_por", "text", (c) => c.references("usuarios.id").onDelete("set null"))
        .execute();

    await db.schema
        .createTable("solicitacoes_cadastro_nova")
        .addColumn("id", "text", (c) => c.primaryKey())
        .addColumn("convite_id", "text", (c) => c.references("convites.id").onDelete("restrict"))
        .addColumn("convite_geral_id", "text", (c) => c.references("convites_gerais.id").onDelete("restrict"))
        .addColumn("indicador_id", "text", (c) => c.references("usuarios.id").onDelete("restrict"))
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
        .addColumn("consentimento_versao", "text")
        .addColumn("consentimento_em", "text")
        .addColumn("consentimento_origem", "text")
        .addColumn("consentimento_ip", "text")
        .addColumn("consentimento_user_agent", "text")
        .addCheckConstraint("solicitacoes_perfil_valido", sql`perfil_solicitado in ('consultor', 'usuario')`)
        .addCheckConstraint("solicitacoes_status_valido", sql`status in ('pendente', 'aprovada', 'recusada')`)
        // veio de exatamente uma origem: convite de consultor OU link geral
        .addCheckConstraint("solicitacoes_uma_origem", sql`(convite_id is null) <> (convite_geral_id is null)`)
        // convite de consultor sempre traz o indicador
        .addCheckConstraint("solicitacoes_convite_tem_indicador", sql`convite_id is null or indicador_id is not null`)
        .execute();

    const colunas = sql.join(COLUNAS_COPIADAS.map((c) => sql.ref(c)));
    await sql`insert into solicitacoes_cadastro_nova (${colunas}) select ${colunas} from solicitacoes_cadastro`.execute(db);
    await db.schema.dropTable("solicitacoes_cadastro").execute();
    await db.schema.alterTable("solicitacoes_cadastro_nova").renameTo("solicitacoes_cadastro").execute();

    await db.schema.createIndex("solicitacoes_status_idx").on("solicitacoes_cadastro").column("status").execute();
    await db.schema.createIndex("solicitacoes_cpf_idx").on("solicitacoes_cadastro").column("cpf").execute();
    await db.schema.createIndex("solicitacoes_email_idx").on("solicitacoes_cadastro").column("email").execute();
    await db.schema.createIndex("solicitacoes_cpf_pendente_unico").on("solicitacoes_cadastro").column("cpf").unique().where(sql.ref("status"), "=", "pendente").execute();
    await db.schema.createIndex("solicitacoes_email_pendente_unico").on("solicitacoes_cadastro").column("email").unique().where(sql.ref("status"), "=", "pendente").execute();
}

export async function down(): Promise<void> {
    throw new Error("A migração 0005 não volta automaticamente: solicitações do link geral não têm indicador nem convite de consultor.");
}
