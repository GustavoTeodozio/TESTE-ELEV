import { PGlite } from "@electric-sql/pglite";
import { Kysely, PostgresDialect } from "kysely";
import { type Db, sqlPrepararSchema } from "../src/db/conexao";
import type { BancoDeDados } from "../src/db/tipos";

/**
 * Postgres de verdade (PGlite, em memória) atrás do mesmo PostgresDialect que a API usa em produção.
 * Ativado com TESTE_BANCO=postgres (npm run test:pg). Uma conexão por vez, como no SQLite.
 */
export const criarDbPostgresTeste = async (): Promise<Db> => {
    const pglite = new PGlite();
    await pglite.exec(sqlPrepararSchema("elev"));
    const consultar = async (texto: string, parametros: unknown[] = []) => {
        const r = await pglite.query<Record<string, unknown>>(texto, parametros);
        const comando = texto.trim().split(/\s+/)[0]?.toUpperCase() ?? "";
        return { rows: r.rows, rowCount: r.affectedRows ?? r.rows.length, command: comando };
    };
    let livre: Promise<void> = Promise.resolve();
    const pool = {
        connect: async () => {
            const anterior = livre;
            let soltar!: () => void;
            livre = new Promise((r) => (soltar = r));
            await anterior;
            return { query: consultar, release: () => soltar() };
        },
        end: async () => pglite.close(),
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return new Kysely<BancoDeDados>({ dialect: new PostgresDialect({ pool: pool as any }) });
};
