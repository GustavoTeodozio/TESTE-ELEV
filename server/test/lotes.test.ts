import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { ClienteApi } from "../src/scripts/cliente-inject";
import { codigoDoLote } from "../src/modulos/lotes/servico";
import { hojeIso, somarMeses } from "../src/shared/tempo";
import { ADMIN, criarAppTeste } from "./apoio";

let t: Awaited<ReturnType<typeof criarAppTeste>>;
let adm: ClienteApi;
const ciclo = hojeIso().slice(0, 7);
const proximo = somarMeses(`${ciclo}-01`, 1).slice(0, 7);

beforeAll(async () => {
    t = await criarAppTeste();
    adm = await t.anon.entrar(ADMIN.email, ADMIN.senha);
});
afterAll(() => t.fechar());

const criar = async (tipo: string, c = ciclo, descricao?: string) => {
    const r = await adm.post("/api/admin/lotes", { tipo, ciclo: c, descricao });
    expect(r.status, JSON.stringify(r.corpo)).toBe(201);
    return r.corpo as { id: string; codigo: string; percentualBps: number };
};

describe("Lotes da carteira", () => {
    it("gera o código pelo tipo e pelo ciclo", () => {
        expect(codigoDoLote("AU", "2026-12")).toBe("LOTE AU 1226");
        expect(codigoDoLote("IMB", "2027-01")).toBe("LOTE IMB 0127");
    });

    it("sem lotes, o investidor não vê carteira", async () => {
        expect((await adm.get("/api/carteira")).corpo).toEqual({ ciclo: null, lotes: [] });
    });

    it("abre lotes com 0%; não repete tipo no mesmo ciclo; valida tipo e ciclo", async () => {
        const au = await criar("AU", ciclo, "Ouro físico custodiado.");
        expect(au).toMatchObject({ codigo: codigoDoLote("AU", ciclo), percentualBps: 0, status: "aberto", rotulo: "Ouro", descricao: "Ouro físico custodiado." });
        await criar("AUTO");
        const dup = await adm.post("/api/admin/lotes", { tipo: "AU", ciclo });
        expect(dup.status).toBe(409);
        expect(dup.corpo.erro.mensagem).toContain(au.codigo);
        const ruim = await adm.post("/api/admin/lotes", { tipo: "BTC", ciclo: "2026-13" });
        expect(Object.keys(ruim.corpo.erro.campos).sort()).toEqual(["ciclo", "tipo"]);
    });

    it("percentuais: todos os lotes abertos de uma vez, somando 100%", async () => {
        const { lotes } = (await adm.get("/api/admin/lotes")).corpo as { lotes: { id: string; tipo: string }[] };
        const [au, auto] = [lotes.find((l) => l.tipo === "AU")!, lotes.find((l) => l.tipo === "AUTO")!];
        const errado = await adm.post("/api/admin/lotes/percentuais", { ciclo, itens: [{ id: au.id, percentualBps: 6000 }, { id: auto.id, percentualBps: 3000 }] });
        expect(errado.status).toBe(422);
        expect(errado.corpo.erro.campos.itens).toMatch(/100%.*90%/);
        const faltando = await adm.post("/api/admin/lotes/percentuais", { ciclo, itens: [{ id: au.id, percentualBps: 10000 }] });
        expect(faltando.corpo.erro.campos.itens).toMatch(/todos os lotes/);
        // enquanto não fecha 100%, o investidor não vê a carteira
        expect((await adm.get("/api/carteira")).corpo.lotes).toEqual([]);

        const ok = await adm.post("/api/admin/lotes/percentuais", { ciclo, itens: [{ id: au.id, percentualBps: 6000 }, { id: auto.id, percentualBps: 4000 }] });
        expect(ok.status, JSON.stringify(ok.corpo)).toBe(200);
        expect(ok.corpo.resumo).toMatchObject({ abertos: 2, somaBps: 10000, proximoCiclo: proximo });
        const carteira = (await adm.get("/api/carteira")).corpo;
        expect(carteira.ciclo).toBe(ciclo);
        expect(carteira.lotes.map((l: { tipo: string; percentualBps: number }) => [l.tipo, l.percentualBps])).toEqual([
            ["AU", 6000],
            ["AUTO", 4000],
        ]);
    });

    it("fechar um lote zera o percentual e tira da carteira até redistribuir", async () => {
        const { lotes } = (await adm.get("/api/admin/lotes")).corpo as { lotes: { id: string; tipo: string }[] };
        const auto = lotes.find((l) => l.tipo === "AUTO")!;
        const r = await adm.patch(`/api/admin/lotes/${auto.id}`, { status: "fechado", descricao: "Encerrado no ciclo." });
        expect(r.corpo).toMatchObject({ status: "fechado", percentualBps: 0, descricao: "Encerrado no ciclo." });
        expect((await adm.get("/api/carteira")).corpo.lotes).toEqual([]);
        const au = lotes.find((l) => l.tipo === "AU")!;
        expect((await adm.post("/api/admin/lotes/percentuais", { ciclo, itens: [{ id: au.id, percentualBps: 10000 }] })).status).toBe(200);
        expect((await adm.get("/api/carteira")).corpo.lotes).toHaveLength(1);
        expect((await adm.patch("/api/admin/lotes/nao-existe", { status: "aberto" })).status).toBe(404);
    });

    it("lotes do próximo ciclo não mudam a carteira vigente; a tela do admin lista os ciclos", async () => {
        await criar("IMB", proximo);
        const r = (await adm.get(`/api/admin/lotes?ciclo=${proximo}`)).corpo;
        expect(r.ciclo).toBe(proximo);
        expect(r.lotes).toHaveLength(1);
        expect(r.ciclos).toEqual(expect.arrayContaining([ciclo, proximo]));
        expect((await adm.get("/api/carteira")).corpo.ciclo).toBe(ciclo);
    });

    it("só o administrador mexe nos lotes; a carteira exige login", async () => {
        expect((await t.anon.get("/api/carteira")).status).toBe(401);
        expect((await t.anon.get("/api/admin/lotes")).status).toBe(401);
        expect((await t.anon.post("/api/admin/lotes", { tipo: "AU", ciclo })).status).toBe(401);
    });
});
