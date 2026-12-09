import type { PosicaoComissao } from "../../db/tipos";

/**
 * Regras do "Modelo A revisado" (PDF Plano_Carreira_Veiculos_70pct_Revisado, 30/11/2026).
 * Taxas em pontos-base (1% = 100 bps) e dinheiro em centavos, sempre inteiros.
 *
 * - Investidor: 3% ao mês em juros simples por 6 meses, principal restituído no vencimento.
 * - Captador direto: 5% uma única vez + 0,50% ao mês de residual próprio.
 * - Ascendente imediato do captador: 0,50% ao mês.
 * - Segundo ascendente do captador: 0,25% ao mês.
 * Tudo sobre o principal original. Sem ascendente, a parcela dele é omitida.
 * O limite de três posições remuneradas vale por aporte; não limita a profundidade da rede.
 */
export const MODELO_A_REVISADO = {
    codigo: "modelo_a_revisado",
    nome: "Modelo A revisado",
    prazoMeses: 6,
    investidorMensalBps: 300,
    posicoes: [
        { posicao: "captador", unicaBps: 500, mensalBps: 50 },
        { posicao: "ascendente_1", unicaBps: 0, mensalBps: 50 },
        { posicao: "ascendente_2", unicaBps: 0, mensalBps: 25 },
    ] satisfies { posicao: PosicaoComissao; unicaBps: number; mensalBps: number }[],
} as const;

/** Aplica uma taxa em pontos-base, arredondando para o centavo mais próximo. */
export const aplicarBps = (centavos: number, bps: number) => Math.round((centavos * bps) / 10_000);

export type Beneficiario = { id: string; nome: string };

export type LinhaComissao = {
    beneficiario: Beneficiario;
    posicao: PosicaoComissao;
    taxaUnicaBps: number;
    taxaMensalBps: number;
    meses: number;
    parcelaInicialCentavos: number;
    parcelaMensalCentavos: number;
    /** As parcelas do ciclo, uma por mês. */
    parcelasMensaisCentavos: number[];
    totalCentavos: number;
};

/**
 * Comissões de um aporte. `cadeia` = [captador, ascendente imediato, segundo ascendente],
 * do jeito que existir (1 a 3 pessoas; o que passar de 3 é ignorado).
 */
export const calcularComissoes = (principalCentavos: number, cadeia: Beneficiario[]): LinhaComissao[] => {
    const meses = MODELO_A_REVISADO.prazoMeses;
    return cadeia.slice(0, MODELO_A_REVISADO.posicoes.length).map((beneficiario, i) => {
        const regra = MODELO_A_REVISADO.posicoes[i]!;
        const inicial = aplicarBps(principalCentavos, regra.unicaBps);
        const mensal = aplicarBps(principalCentavos, regra.mensalBps);
        return {
            beneficiario,
            posicao: regra.posicao,
            taxaUnicaBps: regra.unicaBps,
            taxaMensalBps: regra.mensalBps,
            meses,
            parcelaInicialCentavos: inicial,
            parcelaMensalCentavos: mensal,
            parcelasMensaisCentavos: Array.from({ length: meses }, () => mensal),
            totalCentavos: inicial + mensal * meses,
        };
    });
};

/** Rendimento do investidor: juros simples sobre o principal, sem capitalização. */
export const calcularRendimentoInvestidor = (principalCentavos: number) => {
    const meses = MODELO_A_REVISADO.prazoMeses;
    const mensal = aplicarBps(principalCentavos, MODELO_A_REVISADO.investidorMensalBps);
    return {
        taxaMensalBps: MODELO_A_REVISADO.investidorMensalBps,
        meses,
        rendimentoMensalCentavos: mensal,
        rendimentoTotalCentavos: mensal * meses,
        principalRestituidoCentavos: principalCentavos,
        totalNoVencimentoCentavos: principalCentavos + mensal * meses,
    };
};
