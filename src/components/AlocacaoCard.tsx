import { Button } from "primereact/button";
import { MeterGroup } from "primereact/metergroup";
import { Tag } from "primereact/tag";
import { alocacao, brl, patrimonio } from "../data";
import { Card } from "./ui";

export const AlocacaoCard = ({ onVerExtrato }: { onVerExtrato?: () => void }) => {
    const total = patrimonio[patrimonio.length - 1] ?? 0;

    return (
        <Card title="Alocação coletiva" actions={<Button icon="pi pi-ellipsis-h" text rounded aria-label="Mais opções" />}>
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontSize: 24, fontWeight: 700 }}>{brl(total)}</span>
                    <Tag severity="success" value="+7,5%" />
                </div>
                <MeterGroup values={alocacao.map((a) => ({ label: a.label, value: a.pct, color: a.color }))} labelList={() => null} pt={{ root: { "aria-label": "Alocação da carteira" } as object }} />
                <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 14 }}>
                    {alocacao.map((a) => (
                        <li key={a.label} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <span style={{ width: 8, height: 8, borderRadius: 999, background: a.color }} aria-hidden="true" />
                            <span style={{ flex: 1, fontWeight: 600 }}>
                                {a.label} <span className="elev-muted">({a.pct}%)</span>
                            </span>
                            <span style={{ fontWeight: 600 }}>{brl((total * a.pct) / 100)}</span>
                        </li>
                    ))}
                </ul>
                <Button label="Ver extrato" icon="pi pi-arrow-right" iconPos="right" outlined className="elev-btn-ghost" onClick={onVerExtrato} />
            </div>
        </Card>
    );
};
