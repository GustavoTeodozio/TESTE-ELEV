/**
 * Operação da carteira coletiva (dados fictícios): frota, lançamentos do mês,
 * comunicados e o motor de cenários usado pelo assistente.
 *
 * Coerência com o resto do app: o investidor demo tem R$ 20.000 numa carteira de
 * R$ 400.000 (5%). Os lançamentos de cada mês somam o resultado da carteira, e
 * 5% desse total é o "resultado retido" exibido em `resultados` (data.ts).
 */
import { meses, resultados } from "./data";

export const CAPITAL_CARTEIRA = 400_000;
export const PARTICIPACAO = 0.05;
/** Prazo do ciclo em dias (contrato de 6 meses). */
export const DIAS_CICLO = 180;
/** Pátio, seguro e vigilância por veículo parado, por dia. */
export const CUSTO_DIA = 45;
/** Obrigações do ciclo sobre o capital (PDF: investidor 18%; investidor + rede 30,5%). */
export const OBRIGACAO_INVESTIDORES = 0.18;
export const CUSTO_FINANCEIRO_TOTAL = 0.305;

/* ------------------------------------------------------------------ frota */

export type Tipo = "Elétrico" | "Combustão";
export type Veiculo = {
    id: string;
    modelo: string;
    marca: string;
    tipo: Tipo;
    /** Preço de compra (antes do leilão). */
    custo: number;
    /** Preparação e manutenção até a revenda. */
    preparo: number;
    /** Preço de revenda esperado. */
    venda: number;
    /** Dias entre a compra e a revenda (giro). */
    dias: number;
};

export const frota: Veiculo[] = [
    { id: "V101", modelo: "Dolphin 2023", marca: "BYD", tipo: "Elétrico", custo: 98_000, preparo: 2_500, venda: 111_400, dias: 50 },
    { id: "V102", modelo: "Ora 03 2023", marca: "GWM", tipo: "Elétrico", custo: 105_000, preparo: 2_000, venda: 118_250, dias: 55 },
    { id: "V103", modelo: "Kwid E-Tech 2023", marca: "Renault", tipo: "Elétrico", custo: 68_000, preparo: 1_500, venda: 76_900, dias: 45 },
    { id: "V104", modelo: "Onix 2022", marca: "Chevrolet", tipo: "Combustão", custo: 62_000, preparo: 3_000, venda: 72_100, dias: 35 },
    { id: "V105", modelo: "Polo 2021", marca: "Volkswagen", tipo: "Combustão", custo: 58_000, preparo: 3_500, venda: 67_900, dias: 35 },
    { id: "V106", modelo: "Argo 2022", marca: "Fiat", tipo: "Combustão", custo: 55_000, preparo: 2_800, venda: 64_250, dias: 30 },
    { id: "V107", modelo: "Corolla 2020", marca: "Toyota", tipo: "Combustão", custo: 92_000, preparo: 4_000, venda: 105_600, dias: 40 },
    { id: "V108", modelo: "HB20 2021", marca: "Hyundai", tipo: "Combustão", custo: 52_000, preparo: 2_500, venda: 60_600, dias: 30 },
];

export const marcas = Array.from(new Set(frota.map((v) => v.marca)));

/* ------------------------------------------------------- motor de cenários */

/** Variação no preço de revenda de um grupo de veículos (pct: 0,10 = +10%). */
export type Choque = { pct: number; tipo?: Tipo; marca?: string };
export type Cenario = {
    preco: Choque[];
    /** Variação nos custos de manutenção (0,2 = +20%). */
    manutencao: number;
    /** Dias extras parado em cada giro. */
    diasExtras: number;
};
export const CENARIO_BASE: Cenario = { preco: [], manutencao: 0, diasExtras: 0 };

const afeta = (c: Choque, v: Veiculo) => (!c.tipo || c.tipo === v.tipo) && (!c.marca || c.marca === v.marca);

export type ResultadoVeiculo = Veiculo & { variacaoPreco: number; lucroGiro: number; giros: number; resultado: number; capital: number };
export type ResultadoCenario = {
    veiculos: ResultadoVeiculo[];
    resultado: number;
    capital: number;
    margem: number;
    cobreInvestidores: boolean;
    cobreCustoTotal: boolean;
};

/**
 * Premissa: a cada revenda o capital volta para um veículo equivalente, então
 * o número de giros no ciclo é 180 ÷ dias parado por giro.
 */
export const simular = (c: Cenario): ResultadoCenario => {
    const veiculos = frota.map((v) => {
        const variacaoPreco = c.preco.filter((ch) => afeta(ch, v)).reduce((s, ch) => s + ch.pct, 0);
        const dias = v.dias + Math.max(0, c.diasExtras);
        const lucroGiro = v.venda * (1 + variacaoPreco) - v.custo - v.preparo * (1 + c.manutencao) - dias * CUSTO_DIA;
        const giros = DIAS_CICLO / dias;
        return { ...v, variacaoPreco, lucroGiro, giros, resultado: lucroGiro * giros, capital: v.custo + v.preparo };
    });
    const resultado = veiculos.reduce((s, v) => s + v.resultado, 0);
    const capital = veiculos.reduce((s, v) => s + v.capital, 0);
    const margem = resultado / capital;
    return { veiculos, resultado, capital, margem, cobreInvestidores: margem >= OBRIGACAO_INVESTIDORES, cobreCustoTotal: margem >= CUSTO_FINANCEIRO_TOTAL };
};

/* ---------------------------------------------- lançamentos e comunicados */

export type Categoria = "Venda de veículo" | "Ajuste a mercado" | "Preparação e manutenção" | "Inatividade" | "Despesas operacionais" | "Capital";
export type Lancamento = {
    id: string;
    mes: number;
    data: string;
    descricao: string;
    categoria: Categoria;
    /** Valor na carteira coletiva (R$). Lançamentos de "Capital" não entram no resultado. */
    valor: number;
    comunicado?: string;
};

export const lancamentos: Lancamento[] = [
    { id: "L0601", mes: 0, data: "03/06/2026", descricao: "Captação do ciclo alocada na compra de 3 veículos", categoria: "Capital", valor: 151_000, comunicado: "C0601" },
    { id: "L0602", mes: 0, data: "28/06/2026", descricao: "Primeiro mês: veículos em preparação, sem vendas", categoria: "Capital", valor: 0 },

    { id: "L0701", mes: 1, data: "14/07/2026", descricao: "Venda do Chevrolet Onix 2021 (combustão)", categoria: "Venda de veículo", valor: 9_800, comunicado: "C0701" },
    { id: "L0702", mes: 1, data: "18/07/2026", descricao: "Preparação do BYD Dolphin (revisão e estética)", categoria: "Preparação e manutenção", valor: -1_200 },
    { id: "L0703", mes: 1, data: "31/07/2026", descricao: "Pátio e seguro de 2 veículos parados", categoria: "Inatividade", valor: -600 },

    { id: "L0801", mes: 2, data: "09/08/2026", descricao: "Venda do Toyota Yaris 2020 (combustão)", categoria: "Venda de veículo", valor: 8_900 },
    { id: "L0802", mes: 2, data: "21/08/2026", descricao: "Troca de pneus e freios do Fiat Argo", categoria: "Preparação e manutenção", valor: -1_100 },
    { id: "L0803", mes: 2, data: "31/08/2026", descricao: "Pátio e seguro de 3 veículos parados", categoria: "Inatividade", valor: -800 },

    { id: "L0901", mes: 3, data: "12/09/2026", descricao: "Ajuste a mercado do BYD Dolphin: elétricos usados caíram 8%", categoria: "Ajuste a mercado", valor: -5_200, comunicado: "C0901" },
    { id: "L0902", mes: 3, data: "20/09/2026", descricao: "Reparo no sistema de recarga do BYD Dolphin", categoria: "Preparação e manutenção", valor: -2_300, comunicado: "C0902" },
    { id: "L0903", mes: 3, data: "30/09/2026", descricao: "18 dias extras de pátio do Dolphin aguardando peça", categoria: "Inatividade", valor: -900, comunicado: "C0902" },
    { id: "L0904", mes: 3, data: "26/09/2026", descricao: "Venda do Fiat Argo 2022 (combustão)", categoria: "Venda de veículo", valor: 4_400 },

    { id: "L1001", mes: 4, data: "08/10/2026", descricao: "Venda do BYD Dolphin após a recuperação de preço", categoria: "Venda de veículo", valor: 6_200, comunicado: "C1001" },
    { id: "L1002", mes: 4, data: "17/10/2026", descricao: "Venda do Volkswagen Polo 2021 (combustão)", categoria: "Venda de veículo", valor: 5_100 },
    { id: "L1003", mes: 4, data: "22/10/2026", descricao: "Preparação do Hyundai HB20", categoria: "Preparação e manutenção", valor: -1_400 },
    { id: "L1004", mes: 4, data: "31/10/2026", descricao: "Pátio e seguro de 3 veículos parados", categoria: "Inatividade", valor: -900 },

    { id: "L1101", mes: 5, data: "06/11/2026", descricao: "Venda do Renault Kwid E-Tech (elétrico)", categoria: "Venda de veículo", valor: 4_800 },
    { id: "L1102", mes: 5, data: "19/11/2026", descricao: "Venda do Hyundai HB20 2021 (combustão)", categoria: "Venda de veículo", valor: 7_300, comunicado: "C1101" },
    { id: "L1103", mes: 5, data: "24/11/2026", descricao: "Preparação do novo lote (2 veículos)", categoria: "Preparação e manutenção", valor: -1_300 },
    { id: "L1104", mes: 5, data: "30/11/2026", descricao: "Despesas administrativas e de documentação", categoria: "Despesas operacionais", valor: -800 },
];

export type Comunicado = { id: string; mes: number; data: string; titulo: string; texto: string };
export const comunicados: Comunicado[] = [
    { id: "C0601", mes: 0, data: "03/06/2026", titulo: "Início do ciclo", texto: "Capital do ciclo alocado na compra de três veículos antes do leilão. Resultados começam a ser apurados nas primeiras revendas." },
    { id: "C0701", mes: 1, data: "15/07/2026", titulo: "Primeira revenda do ciclo", texto: "O Chevrolet Onix foi revendido em 31 dias, abaixo do giro previsto de 35 dias." },
    {
        id: "C0901",
        mes: 3,
        data: "12/09/2026",
        titulo: "Queda no preço dos elétricos usados",
        texto: "A tabela de referência de elétricos usados recuou cerca de 8% depois de cortes de preço em modelos novos. O BYD Dolphin em estoque foi reprecificado a mercado.",
    },
    { id: "C0902", mes: 3, data: "20/09/2026", titulo: "Dolphin em manutenção", texto: "O Dolphin ficou 18 dias a mais no pátio aguardando peça do sistema de recarga, o que adicionou custo de reparo e de inatividade." },
    { id: "C1001", mes: 4, data: "09/10/2026", titulo: "Recuperação do Dolphin", texto: "Com a estabilização dos preços, o Dolphin foi revendido e recuperou parte do ajuste de setembro." },
    { id: "C1101", mes: 5, data: "20/11/2026", titulo: "Novembro: duas revendas", texto: "Kwid E-Tech e HB20 revendidos. Novo lote de dois veículos em preparação para o próximo mês." },
];

/* ------------------------------------------------------------- consultas */

export const doMes = (mes: number) => lancamentos.filter((l) => l.mes === mes);
export const ehResultado = (l: Lancamento) => l.categoria !== "Capital";
export const resultadoCarteira = (mes: number) => doMes(mes).filter(ehResultado).reduce((s, l) => s + l.valor, 0);
export const suaParte = (valor: number) => valor * PARTICIPACAO;
export const comunicadosDoMes = (mes: number) => comunicados.filter((c) => c.mes === mes);
export const nomeMes = (mes: number) => meses[mes] ?? "";
export const MESES_LONGOS = ["junho", "julho", "agosto", "setembro", "outubro", "novembro"];

// trava de coerência: os lançamentos precisam explicar o "resultado retido" já exibido no app
if (import.meta.env?.DEV) {
    meses.forEach((_, i) => {
        const esperado = resultados[i] ?? 0;
        const calculado = suaParte(resultadoCarteira(i));
        if (Math.abs(esperado - calculado) > 0.01) console.warn(`Lançamentos de ${meses[i]} somam ${calculado}, mas o resultado exibido é ${esperado}.`);
    });
}
