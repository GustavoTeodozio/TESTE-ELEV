export const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const meses = ["Jun", "Jul", "Ago", "Set", "Out", "Nov"];
export const resultados = [0, 400, 350, -200, 450, 500];

/** Nome da carteira em que os aportes são alocados. */
export const NOME_CARTEIRA = "Crowdfunding";

/* ---------- Plano vigente: "modelo_b_rendimento" (comissões sobre o rendimento do investidor) ---------- */

/** Parâmetros do contrato e da rede. Hipóteses, não valores validados. O servidor usa os mesmos (modelo-a.ts). */
export const PLANO = {
    prazoMeses: 12,
    remuneracaoInvestidorMes: 0.03, // 3% a.m., juros simples, sem capitalização
    aporteMinimo: 1000, // R$ 1.000,00
    aporteMinimoAdmin: 1, // R$ 1,00: só o admin, com a própria conta, para testar o pagamento real
    limiteCompliance: 20000, // a partir de R$ 20.000,00 o aporte passa pela análise de compliance (hoje só um aviso na tela)
    indicacaoDireta: 0.05, // pago uma única vez ao captador direto
    indicacaoNivel2: 0.02, // pago uma única vez ao 1º ascendente
    indicacaoNivel3: 0.01, // pago uma única vez ao 2º ascendente
    // fatias do rendimento mensal do investidor (3% a.m. do principal)
    rendimentoCaptador: 0.2, // 20% do rendimento = 0,60% a.m. do principal
    rendimentoAscendente1: 0.15, // 15% do rendimento = 0,45% a.m.
    rendimentoAscendente2: 0.1, // 10% do rendimento = 0,30% a.m. (não há 4º nível)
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
        comissoes.push({ consultor: direto.nome, tipo: "20% do rendimento", valor: remuneracaoMensal * PLANO.rendimentoCaptador * n });
        const asc1 = consultores.find((c) => c.id === direto.ascendente);
        if (asc1) {
            comissoes.push({ consultor: asc1.nome, tipo: "Indicação 2º nível (2%, única)", valor: valor * PLANO.indicacaoNivel2 });
            comissoes.push({ consultor: asc1.nome, tipo: "15% do rendimento", valor: remuneracaoMensal * PLANO.rendimentoAscendente1 * n });
            const asc2 = consultores.find((c) => c.id === asc1.ascendente);
            if (asc2) {
                comissoes.push({ consultor: asc2.nome, tipo: "Indicação 3º nível (1%, única)", valor: valor * PLANO.indicacaoNivel3 });
                comissoes.push({ consultor: asc2.nome, tipo: "10% do rendimento", valor: remuneracaoMensal * PLANO.rendimentoAscendente2 * n });
            }
        }
    }
    const totalRede = comissoes.reduce((s, c) => s + c.valor, 0);
    return { remuneracaoMensal, remuneracaoTotal, comissoes, totalRede, custoFinanceiro: remuneracaoTotal + totalRede };
};

export type Aporte = {
    id: string;
    valor: number;
    data: string; // ISO yyyy-mm-dd
    vencimento: string; // ISO yyyy-mm-dd
};

export const dataBR = (iso: string) => iso.split("-").reverse().join("/");

export const AVISO_LEGAL =
    "ELEV Invest - Rendimento pré fixado de 3% ao mês, com contrato por 12 meses. Liquidez imediata dentro das regras do contrato.";
