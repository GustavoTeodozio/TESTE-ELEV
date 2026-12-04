import { useMemo, useState } from "react";
import { Button } from "primereact/button";
import { Chart } from "primereact/chart";
import { Checkbox } from "primereact/checkbox";
import { InputNumber } from "primereact/inputnumber";
import { Slider } from "primereact/slider";
import { brl } from "../data";
import { Card } from "./ui";

const PRESETS = [500, 1000, 5000, 10000, 50000];

export const Simulador = () => {
    const [aporte, setAporte] = useState<number>(5000);
    const [meses, setMeses] = useState(6);
    const [taxa, setTaxa] = useState<number>(2.5);
    const [reinvestir, setReinvestir] = useState(true);

    const { serie, total } = useMemo(() => {
        const r = taxa / 100;
        const serie = Array.from({ length: meses + 1 }, (_, i) => (reinvestir ? aporte * (1 + r) ** i : aporte * (1 + r * i)));
        return { serie, total: serie[meses] ?? aporte };
    }, [aporte, meses, taxa, reinvestir]);

    const chartData = {
        labels: serie.map((_, i) => `${i}m`),
        datasets: [{ data: serie, borderColor: "#3DDC97", backgroundColor: "rgba(61,220,151,0.12)", fill: true, tension: 0.35, pointRadius: 3 }],
    };
    const chartOptions = {
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { x: { grid: { display: false }, ticks: { color: "#93A4BF" } }, y: { display: false } },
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
                                    className={aporte === v ? undefined : "elev-btn-ghost"}
                                    label={brl(v).replace(",00", "")}
                                    onClick={() => setAporte(v)}
                                />
                            ))}
                        </div>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                        <div style={{ display: "flex", justifyContent: "space-between" }}>
                            <span id="prazo-label" style={{ fontWeight: 500 }}>
                                Prazo
                            </span>
                            <strong>{meses} meses</strong>
                        </div>
                        <Slider value={meses} onChange={(e) => setMeses(e.value as number)} min={1} max={24} aria-labelledby="prazo-label" />
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                        <label htmlFor="taxa" style={{ fontWeight: 500 }}>
                            Cenário mensal hipotético (%)
                        </label>
                        <InputNumber inputId="taxa" value={taxa} onValueChange={(e) => setTaxa(e.value ?? 0)} minFractionDigits={1} maxFractionDigits={2} suffix=" %" locale="pt-BR" />
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <Checkbox inputId="reinvestir" checked={reinvestir} onChange={(e) => setReinvestir(!!e.checked)} />
                        <label htmlFor="reinvestir">Reinvestir resultados (juros compostos)</label>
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
                            <div className="elev-kpi-label">Acumulado</div>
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
                Simulação matemática antes de tributos, com taxa constante. Resultados reais podem ser inferiores ou negativos.
            </p>
        </Card>
    );
};
