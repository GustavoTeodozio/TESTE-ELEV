import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import Database from "better-sqlite3";
import { Kysely, PostgresAdapter, PostgresDialect, SqliteDialect } from "kysely";
import pg from "pg";
import type { BancoDeDados } from "./tipos";

export type Db = Kysely<BancoDeDados>;

/**
 * Abre o banco:
 * - com DATABASE_URL: Postgres (Supabase);
 * - sem ela: SQLite em arquivo (ou ":memory:" nos testes).
 * As consultas e migrações usam só recursos comuns aos dois (incluindo WITH RECURSIVE e ON CONFLICT).
 */
export const abrirBanco = (config: { DATABASE_URL?: string; DATABASE_CA?: string; DB_SCHEMA: string; DB_PATH: string }): Db =>
    config.DATABASE_URL ? criarDbPostgres(config.DATABASE_URL, config.DB_SCHEMA, config.DATABASE_CA) : criarDb(config.DB_PATH);

export const criarDb = (caminho: string): Db => {
    if (caminho !== ":memory:") mkdirSync(dirname(caminho), { recursive: true });
    const sqlite = new Database(caminho);
    sqlite.pragma("journal_mode = WAL");
    sqlite.pragma("foreign_keys = ON");
    return new Kysely<BancoDeDados>({ dialect: new SqliteDialect({ database: sqlite }) });
};

/** Comandos rodados em cada conexão nova: o schema próprio da ELEV vira o padrão. */
export const sqlPrepararSchema = (schema: string) => {
    if (!/^[a-z_][a-z0-9_]*$/.test(schema)) throw new Error(`DB_SCHEMA inválido: ${schema}`);
    return `create schema if not exists "${schema}"; set search_path to "${schema}"`;
};

/**
 * Postgres. As tabelas ficam num schema próprio (DB_SCHEMA, padrão "elev") e não no "public":
 * no Supabase o "public" é exposto pela API REST com a chave publicável, e estes dados
 * (CPF, endereço, documentos) só podem ser lidos pela nossa API.
 *
 * TLS: na rede interna (host sem ponto, ex.: Postgres do Easypanel) ou com ?sslmode=disable, sem TLS.
 * Fora dela: com DATABASE_CA (o certificado do Supabase, em Settings > Database > SSL), o servidor é
 * verificado; sem ela, a conexão é cifrada mas o certificado não é conferido.
 */
export const criarDbPostgres = (url: string, schema: string, ca?: string): Db => {
    const endereco = new URL(url);
    const semTls = endereco.searchParams.get("sslmode") === "disable";
    endereco.searchParams.delete("sslmode"); // o TLS é configurado abaixo; o sslmode da URL sobrescreveria
    // sem TLS: máquina local ou rede interna (ex.: Postgres do Easypanel, host "projeto_servico", sem ponto)
    const interno = ["localhost", "127.0.0.1", "::1"].includes(endereco.hostname) || !endereco.hostname.includes(".");
    const pool = new pg.Pool({
        connectionString: endereco.toString(),
        ssl: semTls || interno ? false : ca ? { ca: ca.replace(/\\n/g, "\n") } : { rejectUnauthorized: false },
        max: 10,
    });
    const preparar = sqlPrepararSchema(schema);
    pool.on("connect", (cliente) => {
        cliente.query(preparar).catch((e: unknown) => console.error("Falha ao preparar o schema do banco:", e));
    });
    return new Kysely<BancoDeDados>({ dialect: new PostgresDialect({ pool }) });
};

/** Verdadeiro no Postgres. Usado para recursos que o SQLite não tem (ex.: SELECT ... FOR UPDATE). */
export const ehPostgres = (db: Pick<Db, "getExecutor">): boolean => db.getExecutor().adapter instanceof PostgresAdapter;
