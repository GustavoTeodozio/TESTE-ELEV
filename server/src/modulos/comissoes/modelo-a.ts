import type { PosicaoComissao } from "../../db/tipos";

/**
 * Planos de remuneração. Taxas em pontos-base (1% = 100 bps) e dinheiro em centavos, sempre inteiros.
 * Cada aporte grava o código do plano e o retrato das comissões: mudar o plano vigente não altera o histórico.
 */
type RegraPosicao = {
    posicao: PosicaoComissao;
    /** Pagamento único sobre o principal (só o captador). */
    unicaBps: number;
    /** Modelo A: % ao mês sobre o principal. */
    mensalBps?: number;
    /** Modelo B: % do rendimento mensal do investidor. */
    rendimentoBps?: number;
};

export type Plano = {
    codigo: string;
    nome: string;
    prazoMeses: number;
    /** Rendimento do investidor: % ao mês sobre o principal, juros simples. */
    investidorMensalBps: number;
    /** Captador, ascendente imediato e segundo ascendente; sem ascendente, a parcela dele é omitida. */
    posicoes: RegraPosicao[];
};

/**
 * Modelo A revisado (PDF de 30/11/2026), sobre o principal, 6 meses:
 * captador 5% única + 0,50% a.m.; 1º ascendente 0,50% a.m.; 2º ascendente 0,25% a.m.
 * Mantido para os aportes registrados nele.
 */
export const MODELO_A_REVISADO: Plano = {
    codigo: "modelo_a_revisado",
    nome: "Modelo A revisado",
    prazoMeses: 6,
    investidorMensalBps: 300,
    posicoes: [
        { posicao: "captador", unicaBps: 500, mensalBps: 50 },
        { posicao: "ascendente_1", unicaBps: 0, mensalBps: 50 },
        { posicao: "ascendente_2", unicaBps: 0, mensalBps: 25 },
    ],
};

/**
 * Modelo B, sobre o rendimento, 12 meses (vigente).
 * - Investidor: 3% a.m. em juros simples, principal restituído no vencimento.
 * - Captador (Executivo): 5% uma vez sobre o aporte + 20% do rendimento mensal do investidor.
 * - 1º ascendente: 2% uma vez + 15% do rendimento mensal. 2º ascendente: 1% uma vez + 10% do rendimento mensal.
 *   (o bônus de 2% e 1% entrou em 21/12/2026, também para os aportes já lançados: migração 0017)
 * A base mensal é o rendimento do investidor, não o aporte.
 */
export const MODELO_B_RENDIMENTO: Plano = {
    codigo: "modelo_b_rendimento",
    nome: "Modelo B (sobre o rendimento)",
    prazoMeses: 12,
    investidorMensalBps: 300,
    posicoes: [
        { posicao: "captador", unicaBps: 500, rendimentoBps: 2000 },
        { posicao: "ascendente_1", unicaBps: 200, rendimentoBps: 1500 },
        { posicao: "ascendente_2", unicaBps: 100, rendimentoBps: 1000 },
    ],
};

/** Plano dos aportes novos. */
export const PLANO_VIGENTE = MODELO_B_RENDIMENTO;

export const PLANOS: Record<string, Plano> = { [MODELO_A_REVISADO.codigo]: MODELO_A_REVISADO, [MODELO_B_RENDIMENTO.codigo]: MODELO_B_RENDIMENTO };

/** Aporte mínimo: R$ 1.000. */
export const APORTE_MINIMO_CENTAVOS = 1_000_00;

/** Aplica uma taxa em pontos-base, arredondando para o centavo mais próximo. */
export const aplicarBps = (centavos: number, bps: number) => Math.round((centavos * bps) / 10_000);

export type Beneficiario = { id: string; nome: string };

export type LinhaComissao = {
    beneficiario: Beneficiario;
    posicao: PosicaoComissao;
    taxaUnicaBps: number;
    /** Equivalente ao mês sobre o principal (Modelo B: % do rendimento × 3%). */
    taxaMensalBps: number;
    /** Modelo B: % do rendimento mensal; Modelo A: null. */
    percentualRendimentoBps: number | null;
    meses: number;
    parcelaInicialCentavos: number;
    parcelaMensalCentavos: number;
    /** As parcelas do ciclo, uma por mês. */
    parcelasMensaisCentavos: number[];
    totalCentavos: number;
};

/** Rendimento do investidor: juros simples sobre o principal, sem capitalização. */
export const calcularRendimentoInvestidor = (principalCentavos: number, plano: Plano = PLANO_VIGENTE) => {
    const meses = plano.prazoMeses;
    const mensal = aplicarBps(principalCentavos, plano.investidorMensalBps);
    return {
        taxaMensalBps: plano.investidorMensalBps,
        meses,
        rendimentoMensalCentavos: mensal,
        rendimentoTotalCentavos: mensal * meses,
        principalRestituidoCentavos: principalCentavos,
        totalNoVencimentoCentavos: principalCentavos + mensal * meses,
    };
};

/**
 * Comissões de um aporte. `cadeia` = [captador, ascendente imediato, segundo ascendente],
 * do jeito que existir (0 a 3 pessoas; o que passar de 3 é ignorado). Sem captador: nenhuma comissão.
 */
export const calcularComissoes = (principalCentavos: number, cadeia: Beneficiario[], plano: Plano = PLANO_VIGENTE): LinhaComissao[] => {
    const meses = plano.prazoMeses;
    const rendimentoMensal = aplicarBps(principalCentavos, plano.investidorMensalBps);
    return cadeia.slice(0, plano.posicoes.length).map((beneficiario, i) => {
        const regra = plano.posicoes[i]!;
        const inicial = aplicarBps(principalCentavos, regra.unicaBps);
        const sobreRendimento = regra.rendimentoBps !== undefined;
        const mensal = sobreRendimento ? aplicarBps(rendimentoMensal, regra.rendimentoBps!) : aplicarBps(principalCentavos, regra.mensalBps ?? 0);
        return {
            beneficiario,
            posicao: regra.posicao,
            taxaUnicaBps: regra.unicaBps,
            taxaMensalBps: sobreRendimento ? Math.round((regra.rendimentoBps! * plano.investidorMensalBps) / 10_000) : (regra.mensalBps ?? 0),
            percentualRendimentoBps: sobreRendimento ? regra.rendimentoBps! : null,
            meses,
            parcelaInicialCentavos: inicial,
            parcelaMensalCentavos: mensal,
            parcelasMensaisCentavos: Array.from({ length: meses }, () => mensal),
            totalCentavos: inicial + mensal * meses,
        };
    });
};
