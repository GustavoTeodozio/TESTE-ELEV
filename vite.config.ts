import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Em desenvolvimento, /api vai para o backend (server/). API_URL troca o destino (ex.: testes e2e).
const proxy = { "/api": { target: process.env.API_URL ?? "http://127.0.0.1:3333", changeOrigin: false } };

// `vite preview` aplica os mesmos cabeçalhos de segurança do Vercel (para conferir a CSP antes de publicar)
const vercel = JSON.parse(readFileSync(new URL("./vercel.json", import.meta.url), "utf8")) as { headers: { headers: { key: string; value: string }[] }[] };
const cabecalhosProducao = Object.fromEntries(vercel.headers.flatMap((h) => h.headers.map((c) => [c.key, c.value])));

export default defineConfig({
    plugins: [react()],
    server: { proxy },
    preview: { proxy, headers: cabecalhosProducao },
});
