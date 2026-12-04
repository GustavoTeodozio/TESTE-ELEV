import { useMemo, useState } from "react";
import { Button } from "primereact/button";
import { Chart } from "primereact/chart";
import { InputNumber } from "primereact/inputnumber";
import { brl, PLANO } from "../data";
import { Card } from "./ui";

const PRESETS = [500, 1000, 5000, 10000, 50000];
/** Teto do rendimento mensal (contrato: até 3% a.m.). */
const TAXA_MAX = PLANO.remuneracaoInvestidorMes * 100;
/** Prazo fixo do contrato. */
const MESES = PLANO.prazoMeses;

export const Simulador = () => {
    const [aporte, setAporte] = useState<number>(5000);
    const [taxa, setTaxa] = useState<number>(TAXA_MAX);
    const meses = MESES;

    // juros simples, sem capitalização: o rendimento incide sempre sobre o aporte original
    const { serie, total } = useMemo(() => {
        const r = Math.min(Math.max(taxa, 0), TAXA_MAX) / 100;
        const serie = Array.from({ length: meses + 1 }, (_, i) => aporte * (1 + r * i));
        return { serie, total: serie[meses] ?? aporte };
    }, [aporte, meses, taxa]);

    const chartData = {
        labels: serie.map((_, i) => `${i}m`),
        datasets: [{ data: serie, borderColor: "#65E5A0", backgroundColor: "rgba(70,213,135,0.12)", pointBackgroundColor: "#92FFC1", fill: true, tension: 0.35, pointRadius: 3 }],
    };
    const chartOptions = {
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { x: { grid: { display: false }, ticks: { color: "#A4BDB0" } }, y: { display: false } },
    };

    return (
        <Card title="Simulador de investimento">
            <div className="elev-row elev-split" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 28 }}>
                <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                        <label htmlFor="aporte" style={{ fontWeight: 500 }}>
                            Valor do aporte
                        </label>
                        <InputNumber inputId="aporte" value={aporte} onValueChange={(e) => setAporte(e.value ?? 0)} mode="currency" currency="BRL" locale="pt-BR" />
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                            {PRESETS.map((v) => (
                                <Button
                                    key={v}
                                    size="small"
                                    rounded
                                    outlined={aporte !== v}
                                    className={aporte === v ? "elev-btn-light" : "elev-btn-ghost"}
                                    label={brl(v).replace(",00", "")}
                                    onClick={() => setAporte(v)}
                                />
                            ))}
                        </div>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                        <span style={{ fontWeight: 500 }}>Prazo do contrato</span>
                        <span className="p-tag elev-pill">
                            <i className="pi pi-lock" aria-hidden="true" style={{ fontSize: 10, marginRight: 6 }} />
                            {meses} meses (fixo)
                        </span>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                        <label htmlFor="taxa" style={{ fontWeight: 500 }}>
                            Rendimento mensal (até {TAXA_MAX.toLocaleString("pt-BR")}%)
                        </label>
                        <InputNumber
                            inputId="taxa"
                            value={taxa}
                            onValueChange={(e) => setTaxa(Math.min(e.value ?? 0, TAXA_MAX))}
                            min={0}
                            max={TAXA_MAX}
                            minFractionDigits={1}
                            maxFractionDigits={2}
                            suffix=" %"
                            locale="pt-BR"
                            aria-describedby="taxa-ajuda"
                        />
                        <small id="taxa-ajuda" className="elev-muted">
                            Juros simples, sem capitalização. Principal restituído no vencimento.
                        </small>
                    </div>
                </div>
                <div className="elev-card" style={{ background: "var(--elev-card-2)", display: "flex", flexDirection: "column", gap: 16 }}>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 12 }}>
                        <div>
                            <div className="elev-kpi-label">Capital + resultado</div>
                            <div className="elev-kpi-value" style={{ color: "var(--elev-green)", fontSize: 22 }}>
                                {brl(total)}
                            </div>
                        </div>
                        <div>
                            <div className="elev-kpi-label">1º mês</div>
                            <div className="elev-kpi-value" style={{ fontSize: 22 }}>
                                {brl((aporte * taxa) / 100)}
                            </div>
                        </div>
                        <div>
                            <div className="elev-kpi-label">Rendimento em {meses} meses</div>
                            <div className="elev-kpi-value" style={{ fontSize: 22 }}>
                                {brl(total - aporte)}
                            </div>
                        </div>
                    </div>
                    <Chart
                        type="line"
                        data={chartData}
                        options={chartOptions}
                        style={{ height: 200 }}
                        pt={{ canvas: { "aria-label": `Projeção de ${brl(aporte)} por ${meses} meses: chega a ${brl(total)}` } as object }}
                    />
                </div>
            </div>
            <p className="elev-muted" style={{ fontSize: 13, margin: "16px 0 0" }}>
                Simulação antes de tributos, com rendimento de até 3% ao mês sobre o valor aportado e contrato de 6 meses. Resultados reais podem ser inferiores.
            </p>
        </Card>
    );
};
