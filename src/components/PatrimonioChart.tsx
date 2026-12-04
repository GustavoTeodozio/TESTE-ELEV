import { type ReactNode, useMemo, useRef } from "react";
import { Chart } from "primereact/chart";
import { Tag } from "primereact/tag";
import type { ScriptableContext } from "chart.js";
import { brl, meses, patrimonio } from "../data";
import type { Periodo } from "./Toolbar";
import { Card } from "./ui";

const VERDE = "#65E5A0";

/** "R$ 21,5 mil": padrão brasileiro, sem "21.5k". */
const milBR = (v: number) => `R$ ${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`;

/** Passo "redondo" (1, 2, 2,5 ou 5 × 10ⁿ) que divide o intervalo em no máximo 5 faixas. */
const passoRedondo = (amplitude: number) => {
    const bruto = amplitude / 4;
    const base = 10 ** Math.floor(Math.log10(bruto));
    return ([1, 2, 2.5, 5, 10].find((m) => m * base >= bruto) ?? 10) * base;
};

/** Gráfico de área: evolução do patrimônio, ligando só os registros mensais reais. */
export const PatrimonioChart = ({ periodo, onMes, actions }: { periodo: Periodo; onMes?: (mes: number) => void; actions?: ReactNode }) => {
    // ref: o callback muda a cada render, mas as opções do gráfico não precisam ser recriadas
    const onMesRef = useRef(onMes);
    onMesRef.current = onMes;
    const { data, options, atual, variacao } = useMemo(() => {
        const labels = meses.slice(-periodo);
        const valores = patrimonio.slice(-periodo);
        const min = Math.min(...valores);
        const max = Math.max(...valores);
        const passo = passoRedondo(Math.max(max - min, 1));
        const eixoMin = Math.floor((min - passo / 2) / passo) * passo;
        const eixoMax = Math.ceil(max / passo) * passo;
        const primeiro = valores[0] ?? 0;
        const ultimo = valores[valores.length - 1] ?? 0;
        return {
            atual: ultimo,
            variacao: primeiro ? ((ultimo - primeiro) / primeiro) * 100 : 0,
            data: {
                labels,
                datasets: [
                    {
                        label: "Patrimônio",
                        data: valores,
                        borderColor: VERDE,
                        borderWidth: 2,
                        tension: 0, // reta entre registros: não sugere valores intermediários
                        fill: true,
                        // degradê vertical: 35% de opacidade no topo até transparente na base
                        backgroundColor: (ctx: ScriptableContext<"line">) => {
                            const { chart } = ctx;
                            const area = chart.chartArea;
                            if (!area) return "rgba(70, 213, 135, 0.18)";
                            const g = chart.ctx.createLinearGradient(0, area.top, 0, area.bottom);
                            g.addColorStop(0.05, "rgba(70, 213, 135, 0.28)");
                            g.addColorStop(0.95, "rgba(70, 213, 135, 0)");
                            return g;
                        },
                        // pontos visíveis: marcam onde há registro de fato
                        pointRadius: 3.5,
                        pointBackgroundColor: "#92FFC1",
                        pointBorderColor: "#0C241C",
                        pointBorderWidth: 1.5,
                        pointHitRadius: 20,
                        pointHoverRadius: 6,
                        pointHoverBackgroundColor: "#0C241C",
                        pointHoverBorderColor: VERDE,
                        pointHoverBorderWidth: 2,
                    },
                ],
            },
            options: {
                maintainAspectRatio: false,
                animation: false as const,
                layout: { padding: { top: 8, right: 8 } },
                interaction: { mode: "index" as const, intersect: false },
                // clique num mês: pergunta ao assistente por que ele subiu ou caiu
                onClick: (_e: unknown, elementos: { index: number }[]) => {
                    const i = elementos[0]?.index;
                    if (i !== undefined && onMesRef.current) onMesRef.current(meses.indexOf(labels[i] ?? ""));
                },
                onHover: (e: { native?: Event | null }, elementos: unknown[]) => {
                    const alvo = e.native?.target as HTMLElement | undefined;
                    if (alvo) alvo.style.cursor = onMesRef.current && elementos.length ? "pointer" : "default";
                },
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        displayColors: false,
                        callbacks: { label: (ctx: { dataset: { label?: string }; parsed: { y: number } }) => `${ctx.dataset.label}: ${brl(ctx.parsed.y)}` },
                    },
                },
                scales: {
                    x: { grid: { display: false }, border: { display: false }, ticks: { color: "#A4BDB0" }, offset: true },
                    y: {
                        min: eixoMin,
                        max: eixoMax,
                        grid: { color: "rgba(53, 80, 68, 0.8)" },
                        border: { display: false, dash: [3, 4] },
                        ticks: { color: "#A4BDB0", stepSize: passo, maxTicksLimit: 6, callback: (v: string | number) => milBR(Number(v)) },
                    },
                },
            },
        };
    }, [periodo]);

    const labels = data.labels;

    return (
        <Card title="Evolução patrimonial" actions={actions}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "-6px 0 14px" }}>
                <span style={{ fontSize: 24, fontWeight: 700, letterSpacing: "-0.01em" }}>{brl(atual)}</span>
                <Tag severity="success" value={`${variacao >= 0 ? "+" : ""}${variacao.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`} />
            </div>
            <Chart
                type="line"
                data={data}
                options={options}
                style={{ height: 260 }}
                // rótulo direto no canvas: a prop ariaLabel do PrimeReact vaza para a <div> e gera aviso do React
                pt={{ canvas: { "aria-label": `Patrimônio de ${labels[0]} a ${labels[labels.length - 1]}: ${data.datasets[0].data.map((v, i) => `${labels[i]} ${brl(v)}`).join(", ")}` } as object }}
            />
            <p style={{ margin: "12px 0 0", color: "var(--elev-muted)", fontSize: "0.85rem" }}>{onMes ? "Registros mensais fictícios. Clique num mês para o assistente explicar o resultado." : "Registros mensais fictícios, ligados em linha reta."}</p>
        </Card>
    );
};
