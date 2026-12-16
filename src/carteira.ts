/**
 * Patrimônio do investidor a partir dos aportes da conta (o admin vê tudo zerado).
 * Juros simples de 3% a.m. sobre o principal de cada aporte, contados por mês completo, até o vencimento.
 */
import { api } from "./api/cliente";
import type { Aporte, Perfil } from "./api/tipos";
import { useApi } from "./api/useApi";
import { PLANO } from "./data";

export type AporteBase = { principalCentavos: number; dataAporte: string; prazoMeses: number; taxaInvestidorMesBps: number };

/** Só dá os meses do eixo do gráfico do admin (a linha fica reta em zero): R$ 20.000 em 01/06/2026. */
export const APORTES_EXEMPLO: AporteBase[] = [
    { principalCentavos: 20_000_00, dataAporte: "2026-06-01", prazoMeses: PLANO.prazoMeses, taxaInvestidorMesBps: PLANO.remuneracaoInvestidorMes * 10_000 },
];

const ABREV = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

const deISO = (iso: string) => {
    const [a, m, d] = iso.split("-").map(Number);
    return new Date(a ?? 1970, (m ?? 1) - 1, d ?? 1);
};

/** Meses completos entre duas datas (31/01 → 28/02 conta 1 mês). */
export const mesesCompletos = (de: Date, ate: Date) => {
    let m = (ate.getFullYear() - de.getFullYear()) * 12 + (ate.getMonth() - de.getMonth());
    const ultimoDiaAte = new Date(ate.getFullYear(), ate.getMonth() + 1, 0).getDate();
    if (ate.getDate() < Math.min(de.getDate(), ultimoDiaAte)) m -= 1;
    return Math.max(m, 0);
};

/** Valor da carteira numa data: principal dos aportes já feitos + rendimento dos meses completos (até o prazo). */
export const valorEm = (aportes: AporteBase[], data: Date) =>
    aportes.reduce((soma, a) => {
        const inicio = deISO(a.dataAporte);
        if (inicio > data) return soma;
        const meses = Math.min(mesesCompletos(inicio, data), a.prazoMeses);
        return soma + a.principalCentavos + Math.round((a.principalCentavos * a.taxaInvestidorMesBps) / 10_000) * meses;
    }, 0) / 100;

export type PontoCarteira = { rotulo: string; data: Date; valor: number; projetado: boolean };

/**
 * Um ponto por mês: do mês do primeiro aporte até o mês do último vencimento.
 * Cada ponto é o fim do mês (ou o dia do vencimento, no último); os posteriores a hoje são projeção.
 */
export const serieCarteira = (aportes: AporteBase[], hoje = new Date()): PontoCarteira[] => {
    if (!aportes.length) return [];
    const inicios = aportes.map((a) => deISO(a.dataAporte));
    const primeiro = new Date(Math.min(...inicios.map(Number)));
    const fim = new Date(
        Math.max(
            ...aportes.map((a, i) => {
                const d = inicios[i]!;
                const ultimo = new Date(d.getFullYear(), d.getMonth() + a.prazoMeses + 1, 0).getDate();
                return Number(new Date(d.getFullYear(), d.getMonth() + a.prazoMeses, Math.min(d.getDate(), ultimo)));
            }),
        ),
    );
    const pontos: PontoCarteira[] = [];
    // ponto inicial: o dia do primeiro aporte
    pontos.push({ rotulo: `${String(primeiro.getDate()).padStart(2, "0")}/${ABREV[primeiro.getMonth()]}`, data: primeiro, valor: valorEm(aportes, primeiro), projetado: primeiro > hoje });
    for (let ano = primeiro.getFullYear(), mes = primeiro.getMonth(); ; mes++) {
        const fimDoMes = new Date(ano, mes + 1, 0);
        const data = fimDoMes < fim ? fimDoMes : fim;
        if (data <= primeiro) continue;
        const rotulo = `${ABREV[data.getMonth()]}/${String(data.getFullYear()).slice(2)}`;
        pontos.push({ rotulo, data, valor: valorEm(aportes, data), projetado: data > hoje });
        if (data >= fim) break;
    }
    return pontos;
};

/** Aportes que alimentam o painel: os da conta (investidor); o admin não tem aportes próprios e vê tudo vazio. */
export const useAportesDoPainel = (perfil: Perfil) => {
    const real = perfil === "usuario";
    const r = useApi(() => (real ? api<{ itens: Aporte[]; consultorNome?: string | null; pagamentoOnline?: boolean }>("GET", "/aportes") : Promise.resolve(null)), [real]);
    const todos: Aporte[] = real ? (r.dados?.itens ?? []) : [];
    // só o que teve o pagamento confirmado rende e entra nas contas; os aguardando aparecem só na lista de contratos
    const contratos = todos.filter((a) => a.status !== "aguardando_pagamento");
    const aportes: AporteBase[] = contratos;
    return {
        aportes,
        contratos,
        todos,
        consultor: r.dados?.consultorNome ?? null,
        /** InfinitePay ligada no servidor: aparece o botão "Pagar com Pix ou cartão". */
        pagamentoOnline: r.dados?.pagamentoOnline ?? false,
        exemplo: !real,
        carregando: real && r.carregando && !r.dados,
        erro: r.erro,
        recarregar: r.recarregar,
    };
};
