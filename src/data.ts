export const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const meses = ["Jun", "Jul", "Ago", "Set", "Out", "Nov"];
export const patrimonio = [20000, 20400, 20750, 20550, 21000, 21500];
export const resultados = [0, 400, 350, -200, 450, 500];

/** Alocação da carteira coletiva (percentual sobre o patrimônio). */
export const alocacao = [
    { label: "Veículos em operação", pct: 65, color: "#55D58D" },
    { label: "Reserva", pct: 15, color: "#D3B16B" },
    { label: "Liquidez", pct: 20, color: "#4B8878" },
];

export type StatusOperacao = "Em regularização" | "Em comercialização" | "Vendido";
export const operacoes: { id: string; nome: string; status: StatusOperacao; custo: number }[] = [
    { id: "#001", nome: "Veículo 001", status: "Em regularização", custo: 48000 },
    { id: "#002", nome: "Veículo 002", status: "Em comercialização", custo: 62000 },
    { id: "#003", nome: "Veículo 003", status: "Vendido", custo: 39000 },
];

export type Movimento = { id: string; data: string; descricao: string; tipo: "Aporte" | "Resultado"; valor: number };
export const extrato: Movimento[] = [
    { id: "#1001", data: "01/06/2026", descricao: "Aporte inicial", tipo: "Aporte", valor: 20000 },
    ...meses.slice(1).map((m, i) => ({
        id: `#100${i + 2}`,
        data: `${m}/2026`,
        descricao: "Resultado retido",
        tipo: "Resultado" as const,
        valor: resultados[i + 1] ?? 0,
    })),
];

export const rede = [
    { id: "A", nome: "Parceiro A", indicados: ["Parceiro A1", "Parceiro A2"] },
    { id: "B", nome: "Parceiro B", indicados: ["Parceiro B1", "Parceiro B2"] },
    { id: "C", nome: "Parceiro C", indicados: ["Parceiro C1", "Parceiro C2"] },
];

/* ---------- Proposta "Modelo A revisado" (reunião dos sócios, 30/11/2026) ---------- */

/** Parâmetros do contrato e da rede, conforme o PDF da proposta. Hipóteses, não valores validados. */
export const PLANO = {
    prazoMeses: 6,
    remuneracaoInvestidorMes: 0.03, // 3% a.m., juros simples, sem capitalização
    indicacaoDireta: 0.05, // pago uma única vez ao captador direto
    residualProprioMes: 0.005, // 0,50% a.m. ao captador direto
    residualAscendente1Mes: 0.005, // 0,50% a.m. ao ascendente imediato
    residualAscendente2Mes: 0.0025, // 0,25% a.m. ao segundo ascendente (não há 4º nível)
};

export type Consultor = { id: string; nome: string; nivel: number; ascendente: string | null };
/** Cadeia ilustrada no PDF: A → B → C. */
export const consultores: Consultor[] = [
    { id: "A", nome: "Consultor A", nivel: 1, ascendente: null },
    { id: "B", nome: "Consultor B", nivel: 2, ascendente: "A" },
    { id: "C", nome: "Consultor C", nivel: 3, ascendente: "B" },
];

export type Comissao = { consultor: string; tipo: string; valor: number };

/** Calcula remuneração do investidor e comissões geradas por um aporte, em todo o ciclo. */
export const calcularAporte = (valor: number, captadorId: string | null) => {
    const n = PLANO.prazoMeses;
    const remuneracaoMensal = valor * PLANO.remuneracaoInvestidorMes;
    const remuneracaoTotal = remuneracaoMensal * n;

    const comissoes: Comissao[] = [];
    const direto = consultores.find((c) => c.id === captadorId);
    if (direto) {
        comissoes.push({ consultor: direto.nome, tipo: "Indicação direta (5%, única)", valor: valor * PLANO.indicacaoDireta });
        comissoes.push({ consultor: direto.nome, tipo: "Residual próprio (0,50% a.m.)", valor: valor * PLANO.residualProprioMes * n });
        const asc1 = consultores.find((c) => c.id === direto.ascendente);
        if (asc1) {
            comissoes.push({ consultor: asc1.nome, tipo: "Residual ascendente imediato (0,50% a.m.)", valor: valor * PLANO.residualAscendente1Mes * n });
            const asc2 = consultores.find((c) => c.id === asc1.ascendente);
            if (asc2) comissoes.push({ consultor: asc2.nome, tipo: "Residual 2º ascendente (0,25% a.m.)", valor: valor * PLANO.residualAscendente2Mes * n });
        }
    }
    const totalRede = comissoes.reduce((s, c) => s + c.valor, 0);
    return { remuneracaoMensal, remuneracaoTotal, comissoes, totalRede, custoFinanceiro: remuneracaoTotal + totalRede };
};

export type Aporte = {
    id: string;
    investidor: string;
    captadorId: string;
    valor: number;
    data: string; // ISO yyyy-mm-dd
    vencimento: string; // ISO yyyy-mm-dd
};

export const dataBR = (iso: string) => iso.split("-").reverse().join("/");

export const AVISO_LEGAL =
    "ELEV INVEST • Protótipo com dados fictícios. Rendimento de até 3% ao mês, em juros simples, com contrato fixo de 6 meses e restituição do principal no vencimento. Aportes, retiradas e remuneração da rede não estão habilitados. Sujeito à validação jurídica e operacional.";
