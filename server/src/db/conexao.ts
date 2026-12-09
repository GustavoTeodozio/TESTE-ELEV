import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import Database from "better-sqlite3";
import { Kysely, SqliteDialect } from "kysely";
import type { BancoDeDados } from "./tipos";

export type Db = Kysely<BancoDeDados>;

/**
 * Abre o banco. Hoje: SQLite em arquivo (ou ":memory:" nos testes).
 *
 * Para o Supabase: instale `pg` e troque o dialeto por
 *   new PostgresDialect({ pool: new Pool({ connectionString: process.env.DATABASE_URL }) })
 * As consultas e migrações usam só recursos comuns aos dois bancos
 * (incluindo WITH RECURSIVE), então o resto do código não muda.
 */
export const criarDb = (caminho: string): Db => {
    if (caminho !== ":memory:") mkdirSync(dirname(caminho), { recursive: true });
    const sqlite = new Database(caminho);
    sqlite.pragma("journal_mode = WAL");
    sqlite.pragma("foreign_keys = ON");
    return new Kysely<BancoDeDados>({ dialect: new SqliteDialect({ database: sqlite }) });
};
