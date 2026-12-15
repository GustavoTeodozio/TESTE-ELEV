import { type ReactNode, useMemo } from "react";
import { Chart } from "primereact/chart";
import { Skeleton } from "primereact/skeleton";
import { Tag } from "primereact/tag";
import type { ScriptableContext } from "chart.js";
import { type AporteBase, serieCarteira, valorEm } from "../carteira";
import { brl, PLANO } from "../data";
import { Card } from "./ui";

const VERDE = "#18FF00";
const OURO = "#FAD26A";

/** "R$ 21,5 mil": padrão brasileiro, sem "21.5k". */
const milBR = (v: number) => `R$ ${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`;

/** Passo "redondo" (1, 2, 2,5 ou 5 × 10ⁿ) que divide o intervalo em no máximo 5 faixas. */
const passoRedondo = (amplitude: number) => {
    const bruto = amplitude / 4;
    const base = 10 ** Math.floor(Math.log10(bruto));
    return ([1, 2, 2.5, 5, 10].find((m) => m * base >= bruto) ?? 10) * base;
};

/** Gráfico de área: evolução do patrimônio a partir dos aportes, com 3% a.m. em juros simples (linha cheia até hoje, tracejada depois). */
export const PatrimonioChart = ({
    aportes,
    exemplo = false,
    carregando = false,
    actions,
    mes,
    titulo = "Evolução patrimonial",
    compacto = false,
    rodape,
    hoje = new Date(),
}: {
    aportes: AporteBase[];
    /** Mês em foco (o período do painel): mostra o resumo dele acima do gráfico. */
    mes?: Date;
    exemplo?: boolean;
    carregando?: boolean;
    actions?: ReactNode;
    /** Título do cartão (a Visão geral usa "Evolução do investimento", como no design). */
    titulo?: string;
    /** Como no design da Visão geral: sem o valor grande, o resumo do mês e a nota de rodapé. */
    compacto?: boolean;
    /** Conteúdo extra no pé do cartão (a faixa dos últimos aportes, na Visão geral). */
    rodape?: ReactNode;
    hoje?: Date;
}) => {
    const dia = hoje.toDateString();
    const { pontos, data, options, atual, principal } = useMemo(() => {
        // exemplo (admin e consultor): mantém os meses no eixo, mas a linha fica reta em zero
        const pontos = serieCarteira(aportes, hoje).map((p) => (exemplo ? { ...p, valor: 0 } : p));
        const labels = pontos.map((p) => p.rotulo);
        const valores = pontos.map((p) => p.valor);
        // último ponto já realizado: a linha cheia vai até ele e a projeção começa nele
        const ultimoReal = pontos.reduce((u, p, i) => (p.projetado ? u : i), -1);
        const realizado = valores.map((v, i) => (i <= ultimoReal ? v : null));
        const projecao = valores.map((v, i) => (i >= Math.max(ultimoReal, 0) && (pontos[i]?.projetado || i === ultimoReal) ? v : null));
        const min = Math.min(...valores, Infinity);
        const max = Math.max(...valores, 0);
        const passo = passoRedondo(Math.max(max - min, 1));
        const principal = aportes.reduce((s, a) => s + a.principalCentavos, 0) / 100;
        const comum = {
            borderColor: VERDE,
            borderWidth: 2,
            tension: 0,
            pointRadius: 3.5,
            pointBackgroundColor: VERDE,
            pointBorderColor: "#050504",
            pointBorderWidth: 1.5,
            pointHitRadius: 20,
            pointHoverRadius: 6,
            spanGaps: false,
        };
        return {
            pontos,
            principal,
            atual: valorEm(aportes, hoje),
            data: {
                labels,
                datasets: [
                    {
                        ...comum,
                        label: "Patrimônio",
                        data: realizado,
                        fill: true,
                        // degradê vertical: forte no topo, transparente na base
                        backgroundColor: (ctx: ScriptableContext<"line">) => {
                            const area = ctx.chart.chartArea;
                            if (!area) return "rgba(70, 213, 135, 0.18)";
                            const g = ctx.chart.ctx.createLinearGradient(0, area.top, 0, area.bottom);
                            g.addColorStop(0.05, "rgba(24, 255, 0, 0.24)");
                            g.addColorStop(0.6, "rgba(250, 210, 106, 0.06)");
                            g.addColorStop(0.95, "rgba(24, 255, 0, 0)");
                            return g;
                        },
                    },
                    {
                        ...comum,
                        label: "Projeção",
                        data: projecao,
                        fill: false,
                        borderDash: [6, 6],
                        borderColor: "rgba(24, 255, 0, 0.6)",
                        pointBackgroundColor: projecao.map((_, i) => (i === projecao.length - 1 ? OURO : "#050504")),
                        pointBorderColor: projecao.map((_, i) => (i === projecao.length - 1 ? OURO : "rgba(24, 255, 0, 0.6)")),
                        pointRadius: projecao.map((_, i) => (i === projecao.length - 1 ? 5 : 3)),
                    },
                ],
            },
            options: {
                maintainAspectRatio: false,
                animation: false as const,
                layout: { padding: { top: 8, right: 8 } },
                interaction: { mode: "nearest" as const, intersect: false },
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        displayColors: false,
                        callbacks: { label: (ctx: { dataset: { label?: string }; parsed: { y: number } }) => `${ctx.dataset.label}: ${brl(ctx.parsed.y)}` },
                    },
                },
                scales: {
                    x: { grid: { display: false }, border: { display: false }, ticks: { color: "rgba(247, 240, 220, 0.62)", autoSkip: true, maxRotation: 0 }, offset: true },
                    y: {
                        min: max === 0 ? 0 : Math.floor((min - passo / 2) / passo) * passo,
                        max: max === 0 ? 4000 : Math.ceil(max / passo) * passo,
                        grid: { color: "rgba(247, 240, 220, 0.08)" },
                        border: { display: false, dash: [3, 4] },
                        ticks: { color: "rgba(247, 240, 220, 0.62)", stepSize: max === 0 ? 1000 : passo, maxTicksLimit: 6, callback: (v: string | number) => milBR(Number(v)) },
                    },
                },
            },
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [aportes, dia, exemplo]);

    const ganho = principal ? ((atual - principal) / principal) * 100 : 0;

    // resumo do mês em foco: aportado no mês, rendimento do mês e patrimônio no fim dele (ou hoje, no mês corrente)
    const resumo = (() => {
        if (!mes) return null;
        const inicio = new Date(mes.getFullYear(), mes.getMonth(), 1);
        const fimMes = new Date(mes.getFullYear(), mes.getMonth() + 1, 0, 23, 59, 59);
        const fim = fimMes > hoje ? hoje : fimMes;
        const nome = inicio.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
        if (fim < inicio) return { nome, futuro: true, aportado: 0, rendimento: 0, valor: 0 };
        const vespera = new Date(inicio.getTime() - 1);
        const aportado = aportes.filter((a) => a.dataAporte.slice(0, 7) === `${inicio.getFullYear()}-${String(inicio.getMonth() + 1).padStart(2, "0")}`).reduce((s, a) => s + a.principalCentavos, 0) / 100;
        const valor = valorEm(aportes, fim);
        return { nome, futuro: false, aportado, rendimento: valor - valorEm(aportes, vespera) - aportado, valor };
    })();
    const vencimento = pontos[pontos.length - 1];

    return (
        <Card title={titulo} actions={compacto ? <span className="elev-muted elev-card-sub">Projeção dos {PLANO.prazoMeses} meses do contrato</span> : actions} className="elev-card-evolucao">
            {carregando ? (
                <Skeleton height="300px" />
            ) : pontos.length === 0 ? (
                <p className="elev-vazio">Você ainda não tem aportes. Use “Invista aqui” para fazer o primeiro e acompanhar a evolução mês a mês.</p>
            ) : (
                <>
                    {!compacto && (
                    <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "-6px 0 14px", flexWrap: "wrap" }}>
                        <span style={{ fontSize: 24, fontWeight: 700, letterSpacing: "-0.01em" }}>{brl(atual)}</span>
                        <Tag severity="success" value={`+${ganho.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`} />
                        <span className="elev-muted" style={{ fontSize: 13 }}>
                            sobre {brl(principal)} aportados
                        </span>
                    </div>
                    )}
                    {resumo && (
                        <p className="elev-resumo-mes" role="status">
                            <strong style={{ textTransform: "capitalize" }}>{resumo.nome}</strong>
                            {resumo.futuro ? (
                                <span className="elev-muted"> • mês ainda não começou; veja a projeção no gráfico.</span>
                            ) : (
                                <span className="elev-muted">
                                    {" "}
                                    • aportado no mês {brl(resumo.aportado)} • rendimento no mês {brl(resumo.rendimento)} • patrimônio {brl(resumo.valor)}
                                </span>
                            )}
                        </p>
                    )}
                    <Chart
                        type="line"
                        data={data}
                        options={options}
                        style={{ height: 260 }}
                        // rótulo direto no canvas: a prop ariaLabel do PrimeReact vaza para a <div> e gera aviso do React
                        pt={{ canvas: { "aria-label": `Patrimônio mês a mês: ${pontos.map((p) => `${p.rotulo} ${brl(p.valor)}${p.projetado ? " (projeção)" : ""}`).join(", ")}` } as object }}
                    />
                    <div className="elev-legenda-evolucao">
                        <span>
                            <strong>{brl(exemplo ? 0 : principal)}</strong> aportado
                        </span>
                        <span>
                            <strong className="elev-verde">{brl(exemplo ? 0 : atual)}</strong> hoje
                        </span>
                        {vencimento && (
                            <span>
                                <strong className="elev-ouro">{brl(exemplo ? 0 : vencimento.valor)}</strong> no vencimento
                            </span>
                        )}
                    </div>
                    {!compacto && (
                    <p style={{ margin: "12px 0 0", color: "var(--elev-muted)", fontSize: "0.85rem" }}>
                        {exemplo ? "Exemplo com um aporte de R$ 20.000,00. " : ""}3% ao mês em juros simples sobre o valor aportado. Linha cheia: até hoje; tracejada: projeção até o
                        vencimento{vencimento ? ` (${brl(vencimento.valor)})` : ""}.
                    </p>
                    )}
                </>
            )}
            {rodape}
        </Card>
    );
};
