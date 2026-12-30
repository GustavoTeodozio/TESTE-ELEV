import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type ClienteApi, dadosPessoais, documentoTeste, gerarCpf, tokenDoLink } from "../src/scripts/cliente-inject";
import { hojeIso } from "../src/shared/tempo";
import { ADMIN, criarAppTeste } from "./apoio";

const SENHA = "senha-teste-123";
let t: Awaited<ReturnType<typeof criarAppTeste>>;
let adm: ClienteApi;
let eu: ClienteApi;

const aportar = async (valorCentavos: number) => {
    const r = await eu.post("/api/aportes", { valorCentavos, dataAporte: hojeIso() });
    expect(r.status, JSON.stringify(r.corpo)).toBe(201);
    return r.corpo.id as string;
};
const confirmar = async (id: string) => expect((await adm.post(`/api/admin/aportes/${id}/confirmar-pagamento`)).status).toBe(200);
const sonho = async () => (await eu.get("/api/conta/sonho")).corpo;

beforeAll(async () => {
    t = await criarAppTeste();
    adm = await t.anon.entrar(ADMIN.email, ADMIN.senha);
    const c = await adm.formulario("/api/admin/contas", { ...dadosPessoais("Sonia Sonhadora", gerarCpf("707808909"), "sonia@teste.local"), perfil: "usuario", consentimentoDeclarado: "true" }, documentoTeste());
    await t.anon.post("/api/auth/senha", { token: tokenDoLink(c.corpo.linkDefinirSenha), senha: SENHA });
    eu = await t.anon.entrar("sonia@teste.local", SENHA);
});
afterAll(() => t.fechar());

describe("Sonho da pessoa", () => {
    it("começa sem resposta, exige sessão, um dos quatro sonhos e um valor válido", async () => {
        expect((await t.anon.get("/api/conta/sonho")).status).toBe(401);
        expect(await sonho()).toEqual({ sonho: null, valorCentavos: null, aportadoCentavos: 0, pct: 0 });
        for (const ruim of [{ sonho: "iate", valorCentavos: 100_000_00 }, { sonho: "carro" }, { sonho: "carro", valorCentavos: 0 }, { sonho: "carro", valorCentavos: 999_99 }, { sonho: "carro", valorCentavos: 20_000_000_01 }])
            expect((await eu.patch("/api/conta/sonho", ruim)).status, JSON.stringify(ruim)).toBe(422);
    });

    it("carro de R$ 100 mil: R$ 5 mil aportados = 5%; mais R$ 15 mil = 20%; só conta o confirmado", async () => {
        expect((await eu.patch("/api/conta/sonho", { sonho: "carro", valorCentavos: 100_000_00 })).corpo).toEqual({ sonho: "carro", valorCentavos: 100_000_00, aportadoCentavos: 0, pct: 0 });
        const primeiro = await aportar(5_000_00);
        expect((await sonho()).pct).toBe(0); // aguardando o pagamento
        await confirmar(primeiro);
        expect(await sonho()).toMatchObject({ aportadoCentavos: 5_000_00, pct: 5 });
        await confirmar(await aportar(15_000_00));
        expect(await sonho()).toMatchObject({ aportadoCentavos: 20_000_00, pct: 20 });
    });

    it("mudar o sonho ou o valor refaz a conta; para em 100% e não arredonda para cima", async () => {
        expect((await eu.patch("/api/conta/sonho", { sonho: "imovel", valorCentavos: 20_000_000_00 })).corpo).toMatchObject({ sonho: "imovel", pct: 0.1 });
        expect((await eu.patch("/api/conta/sonho", { sonho: "moto", valorCentavos: 20_000_01 })).corpo.pct).toBe(99.9);
        expect((await eu.patch("/api/conta/sonho", { sonho: "moto", valorCentavos: 10_000_00 })).corpo.pct).toBe(100);
        expect((await eu.get("/api/conta/dados")).corpo.cadastro).toMatchObject({ sonho: "moto", sonhoValorCentavos: 10_000_00 });
    });

    describe("no cadastro", () => {
        const cadastrar = async (base9: string, email: string, extras: Record<string, string>) => {
            const link = (await adm.get("/api/admin/links-gerais")).corpo.unico.link as string;
            return t.anon.formulario(`/api/convites/${link.split("/convite/")[1]}/cadastro`, { ...dadosPessoais("Clara Cadastro", gerarCpf(base9), email), ...extras }, documentoTeste());
        };
        const aprovarEEntrar = async (email: string) => {
            const sol = (await adm.get("/api/admin/solicitacoes")).corpo.itens.find((s: any) => s.email === email);
            const ap = await adm.post(`/api/admin/solicitacoes/${sol.id}/aprovar`);
            await t.anon.post("/api/auth/senha", { token: tokenDoLink(ap.corpo.linkDefinirSenha), senha: SENHA });
            return (await t.anon.entrar(email, SENHA)).get("/api/conta/sonho");
        };

        it("a resposta vai para a conta quando o admin aprova", async () => {
            const r = await cadastrar("717818919", "clara@teste.local", { sonho: "carro", sonhoValorCentavos: "10000000" });
            expect(r.status, JSON.stringify(r.corpo)).toBe(201);
            expect((await aprovarEEntrar("clara@teste.local")).corpo).toEqual({ sonho: "carro", valorCentavos: 100_000_00, aportadoCentavos: 0, pct: 0 });
        });

        it("é opcional: sem responder, a conta começa sem sonho", async () => {
            expect((await cadastrar("727828929", "caio@teste.local", {})).status).toBe(201);
            expect((await aprovarEEntrar("caio@teste.local")).corpo).toMatchObject({ sonho: null, valorCentavos: null });
        });

        it("quem escolhe um sonho informa um valor válido, com o erro no campo", async () => {
            for (const [valor, msg] of [["", /Informe o valor/], ["abc", /Informe o valor/], ["99999", /mínimo/]] as const) {
                const r = await cadastrar("737838939", "ruim@teste.local", { sonho: "moto", sonhoValorCentavos: valor });
                expect(r.status).toBe(422);
                expect(r.corpo.erro.campos.sonhoValorCentavos).toMatch(msg);
            }
            expect((await cadastrar("737838939", "ruim@teste.local", { sonho: "iate", sonhoValorCentavos: "10000000" })).corpo.erro.campos.sonho).toBeTruthy();
        });
    });
});
