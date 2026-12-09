import { defineConfig } from "vitest/config";

// Mesmos testes, com o banco num Postgres real (PGlite) em vez do SQLite em memória.
export default defineConfig({ test: { env: { TESTE_BANCO: "postgres" }, testTimeout: 30_000, hookTimeout: 30_000 } });
