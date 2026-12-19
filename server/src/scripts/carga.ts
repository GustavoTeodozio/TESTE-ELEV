/**
 * Teste de carga local: N pessoas ao mesmo tempo fazem login, abrem o painel e pedem um aporte.
 * Sobe a API de verdade (HTTP), num banco SQLite descartável, e mede quanto cada passo demora.
 *
 *   npx tsx src/scripts/carga.ts [pessoas=100] [rodadas=1] [segundos=0]
 *
 * segundos: em quanto tempo as pessoas chegam (0 = todas no mesmo instante, o pior caso).
 *
 * Não toca em nenhum banco real. Com UV_THREADPOOL_SIZE=8 no ambiente, mede o ajuste do Dockerfile.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { montarArquivos } from "../armazenamento/montar";
import { construirApp } from "../app";
import { carregarConfig } from "../config";
import { criarDb } from "../db/conexao";
import { migrarParaUltima } from "../db/migrar";
import { garantirAdminInicial } from "../modulos/auth/servico";
import { novoId } from "../shared/ids";
import { gerarHashSenha } from "../shared/senha";
import { agoraIso } from "../shared/tempo";

const PESSOAS = Number(process.argv[2] ?? 100);
const RODADAS = Number(process.argv[3] ?? 1);
const SEGUNDOS = Number(process.argv[4] ?? 0);
const SENHA = "senha-carga-123";

const pasta = mkdtempSync(join(tmpdir(), "elev-carga-"));
const config = carregarConfig({ NODE_ENV: "test", APP_URL: "http://localhost", ADMIN_EMAIL: "admin@carga.local", ADMIN_SENHA: "senha-admin-carga" });
const db = criarDb(join(pasta, "carga.sqlite"));
await migrarParaUltima(db);
const ctx = { db, ...montarArquivos(config, pasta), config, pagamentos: null, correio: null };
await garantirAdminInicial(ctx);

// contas de investidor já com senha (o hash é o mesmo para todas: só a conferência no login é medida)
const hash = await gerarHashSenha(SENHA);
const agora = agoraIso();
for (let i = 0; i < PESSOAS; i++) {
    await db
        .insertInto("usuarios")
        .values({
            id: novoId(), nome: `Pessoa ${i}`, cpf: String(10_000_000_000 + i), email: `p${i}@carga.local`, data_nascimento: "1990-01-01",
            logradouro: "Rua", numero: "1", complemento: null, bairro: "Centro", cidade: "Cidade", uf: "SP", cep: "01000000",
            perfil: "usuario", status: "ativo", indicador_id: null, senha_hash: hash, documento_id: null, origem: "manual",
            criado_em: agora, atualizado_em: agora,
        })
        .execute();
}

const app = await construirApp(ctx);
await app.listen({ port: 0, host: "127.0.0.1", backlog: 2048 }); // igual ao main.ts
const endereco = app.server.address();
const base = `http://127.0.0.1:${typeof endereco === "object" && endereco ? endereco.port : 0}`;

type Medida = { passo: string; ms: number; ok: boolean; status: number };
const medidas: Medida[] = [];

const chamar = async (passo: string, metodo: string, url: string, corpo?: unknown, cookie?: string) => {
    const t0 = performance.now();
    let r: Response;
    try {
        r = await fetch(base + url, {
            method: metodo,
            headers: { ...(corpo ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}) },
            body: corpo ? JSON.stringify(corpo) : undefined,
        });
        await r.arrayBuffer();
    } catch {
        // conexão recusada (fila de conexões do sistema cheia): conta como erro "0"
        medidas.push({ passo, ms: performance.now() - t0, ok: false, status: 0 });
        return null;
    }
    medidas.push({ passo, ms: performance.now() - t0, ok: r.ok, status: r.status });
    return r;
};

const jornada = async (i: number) => {
    const login = await chamar("login", "POST", "/api/auth/login", { email: `p${i}@carga.local`, senha: SENHA });
    const cookie = (login?.headers.get("set-cookie") ?? "").split(";")[0];
    if (!login?.ok || !cookie) return;
    await chamar("painel (quem sou)", "GET", "/api/auth/eu", undefined, cookie);
    await chamar("painel (aportes)", "GET", "/api/aportes", undefined, cookie);
    await chamar("pedido de aporte", "POST", "/api/aportes", { valorCentavos: 100_000 }, cookie);
};

const pct = (v: number[], p: number) => v[Math.min(v.length - 1, Math.floor((p / 100) * v.length))]!;

console.log(`\nTeste de carga: ${PESSOAS} pessoas ao mesmo tempo, ${RODADAS} rodada(s), chegando em ${SEGUNDOS} s. Conferência de senhas em paralelo: ${process.env.UV_THREADPOOL_SIZE ?? "4"}\n`);
const inicio = performance.now();
for (let r = 0; r < RODADAS; r++) {
    // na 2ª rodada em diante, as mesmas pessoas entram de novo (novo login, novo aporte)
    await Promise.all(
        Array.from({ length: PESSOAS }, (_, i) => new Promise((ok) => setTimeout(ok, (SEGUNDOS * 1000 * i) / PESSOAS)).then(() => jornada(i))),
    );
}
const total = (performance.now() - inicio) / 1000;

for (const passo of [...new Set(medidas.map((m) => m.passo))]) {
    const doPasso = medidas.filter((m) => m.passo === passo);
    const tempos = doPasso.map((m) => m.ms).sort((a, b) => a - b);
    const erros = doPasso.filter((m) => !m.ok);
    const codigos = [...new Set(erros.map((e) => e.status))].join(", ");
    console.log(
        `${passo.padEnd(20)} ${String(doPasso.length).padStart(4)} pedidos | metade em até ${pct(tempos, 50).toFixed(0).padStart(5)} ms | 95% em até ${pct(tempos, 95).toFixed(0).padStart(5)} ms | pior ${tempos.at(-1)!.toFixed(0).padStart(5)} ms | erros ${erros.length}${codigos ? ` (código ${codigos}; 0 = conexão recusada)` : ""}`,
    );
}
console.log(`\nTudo em ${total.toFixed(1)} s.`);

await app.close();
await db.destroy();
rmSync(pasta, { recursive: true, force: true });
