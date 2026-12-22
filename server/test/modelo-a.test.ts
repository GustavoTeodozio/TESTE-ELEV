import { describe, expect, it } from "vitest";
import { aplicarBps, calcularComissoes as calcularVigente, calcularRendimentoInvestidor, MODELO_A_REVISADO, MODELO_B_RENDIMENTO, PLANO_VIGENTE } from "../src/modulos/comissoes/modelo-a";

// Modelo A: histórico (aportes antigos)
const calcularComissoes = (p: number, c: { id: string; nome: string }[]) => calcularVigente(p, c, MODELO_A_REVISADO);

const A = { id: "a", nome: "A" };
const B = { id: "b", nome: "B" };
const C = { id: "c", nome: "C" };
const R$100MIL = 100_000_00;

describe("Modelo A revisado: comissões sobre o principal original, ciclo de 6 meses", () => {
    it("rede A → B → C, C capta R$ 100.000: C 8.000, B 3.000, A 1.500, total 12.500", () => {
        const [c, b, a, ...resto] = calcularComissoes(R$100MIL, [C, B, A]);
        expect(resto).toEqual([]);
        expect(c).toMatchObject({ beneficiario: C, posicao: "captador", parcelaInicialCentavos: 5_000_00, parcelaMensalCentavos: 500_00, totalCentavos: 8_000_00 });
        expect(c!.parcelasMensaisCentavos).toEqual([500_00, 500_00, 500_00, 500_00, 500_00, 500_00]);
        expect(b).toMatchObject({ beneficiario: B, posicao: "ascendente_1", parcelaInicialCentavos: 0, parcelaMensalCentavos: 500_00, totalCentavos: 3_000_00 });
        expect(a).toMatchObject({ beneficiario: A, posicao: "ascendente_2", parcelaInicialCentavos: 0, parcelaMensalCentavos: 250_00, totalCentavos: 1_500_00 });
        expect([c, b, a].reduce((s, l) => s + l!.totalCentavos, 0)).toBe(12_500_00);
    });

    it("só com um ascendente: total 11.000 (a parcela do 2º ascendente é omitida)", () => {
        const linhas = calcularComissoes(R$100MIL, [B, A]);
        expect(linhas.map((l) => l.posicao)).toEqual(["captador", "ascendente_1"]);
        expect(linhas.reduce((s, l) => s + l.totalCentavos, 0)).toBe(11_000_00);
    });

    it("só com o captador: total 8.000", () => {
        const linhas = calcularComissoes(R$100MIL, [A]);
        expect(linhas).toHaveLength(1);
        expect(linhas[0]!.totalCentavos).toBe(8_000_00);
    });

    it("a comissão única de 5% é só do captador", () => {
        const linhas = calcularComissoes(R$100MIL, [C, B, A]);
        expect(linhas.filter((l) => l.parcelaInicialCentavos > 0).map((l) => l.posicao)).toEqual(["captador"]);
    });

    it("limite de três posições remuneradas por aporte (o resto da cadeia é ignorado)", () => {
        expect(calcularComissoes(R$100MIL, [C, B, A, { id: "z", nome: "Z" }])).toHaveLength(3);
    });

    it("precisão de centavos (arredonda cada parcela)", () => {
        expect(aplicarBps(12_345_67, 25)).toBe(3_086); // 0,25% de R$ 12.345,67 = R$ 30,864… → R$ 30,86
        const [c] = calcularComissoes(12_345_67, [C]);
        expect(c!.totalCentavos).toBe(c!.parcelaInicialCentavos + 6 * c!.parcelaMensalCentavos);
    });
});

describe("Investidor: 3% a.m., juros simples, 6 meses", () => {
    it("R$ 100.000 → rendimento 18.000 e principal 100.000 restituído no vencimento", () => {
        expect(calcularRendimentoInvestidor(R$100MIL, MODELO_A_REVISADO)).toEqual({
            taxaMensalBps: 300,
            meses: 6,
            rendimentoMensalCentavos: 3_000_00,
            rendimentoTotalCentavos: 18_000_00,
            principalRestituidoCentavos: R$100MIL,
            totalNoVencimentoCentavos: 118_000_00,
        });
    });
});

describe("Modelo B (vigente): comissões sobre o rendimento do investidor, 12 meses", () => {
    it("é o plano dos aportes novos", () => {
        expect(PLANO_VIGENTE).toBe(MODELO_B_RENDIMENTO);
        expect(PLANO_VIGENTE.prazoMeses).toBe(12);
    });

    it("investidor: R$ 100.000 → 3.000/mês, 36.000 em 12 meses, principal restituído", () => {
        expect(calcularRendimentoInvestidor(R$100MIL)).toEqual({
            taxaMensalBps: 300,
            meses: 12,
            rendimentoMensalCentavos: 3_000_00,
            rendimentoTotalCentavos: 36_000_00,
            principalRestituidoCentavos: R$100MIL,
            totalNoVencimentoCentavos: 136_000_00,
        });
    });

    it("captador 5% única + 20% do rendimento; 1º ascendente 2% única + 15%; 2º ascendente 1% única + 10%", () => {
        const [c, b, a] = calcularVigente(R$100MIL, [C, B, A]);
        expect(c).toMatchObject({ posicao: "captador", parcelaInicialCentavos: 5_000_00, parcelaMensalCentavos: 600_00, percentualRendimentoBps: 2000, taxaMensalBps: 60, totalCentavos: 12_200_00 });
        expect(b).toMatchObject({ posicao: "ascendente_1", taxaUnicaBps: 200, parcelaInicialCentavos: 2_000_00, parcelaMensalCentavos: 450_00, percentualRendimentoBps: 1500, taxaMensalBps: 45, totalCentavos: 7_400_00 });
        expect(a).toMatchObject({ posicao: "ascendente_2", taxaUnicaBps: 100, parcelaInicialCentavos: 1_000_00, parcelaMensalCentavos: 300_00, percentualRendimentoBps: 1000, taxaMensalBps: 30, totalCentavos: 4_600_00 });
        expect(c!.parcelasMensaisCentavos).toHaveLength(12);
    });

    it("a base mensal é o rendimento (arredondado), não o aporte", () => {
        // R$ 1.234,57 → rendimento 37,04 (3%) → 20% = 7,41 (sobre o principal daria 0,60% = 7,41; aqui confere a ordem do arredondamento)
        const [c] = calcularVigente(1_234_57, [C]);
        expect(c!.parcelaMensalCentavos).toBe(aplicarBps(aplicarBps(1_234_57, 300), 2000));
    });

    it("sem captador (direto ELEV): nenhuma comissão", () => {
        expect(calcularVigente(R$100MIL, [])).toEqual([]);
    });
});
