import { MeterGroup } from "primereact/metergroup";
import { Button } from "primereact/button";
import { alocacao, brl, NOME_CARTEIRA } from "../data";
import { Card } from "./ui";

/** Alocação da carteira em lotes; os percentuais vêm de `alocacao` (data.ts). `total` é o capital aportado, em reais. */
export const AlocacaoCard = ({ total, onVerExtrato }: { total: number; onVerExtrato?: () => void }) => (
    <Card title="Alocação da carteira">
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <div>
                <div className="elev-muted" style={{ fontSize: 13, marginBottom: 4 }}>
                    {NOME_CARTEIRA}
                </div>
                <span style={{ fontSize: 24, fontWeight: 700 }}>{brl(total)}</span>
            </div>
            <MeterGroup values={alocacao.map((a) => ({ label: a.lote, value: a.pct, color: a.color }))} labelList={() => null} pt={{ root: { "aria-label": "Alocação da carteira por lote" } as object }} />
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 14 }}>
                {alocacao.map((a) => (
                    <li key={a.lote} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span style={{ width: 8, height: 8, borderRadius: 999, background: a.color, flexShrink: 0 }} aria-hidden="true" />
                        <span style={{ flex: 1, minWidth: 0 }}>
                            <span style={{ fontWeight: 600 }}>{a.lote}</span>{" "}
                            <span className="elev-muted">
                                {a.label} ({a.pct}%)
                            </span>
                        </span>
                        <span style={{ fontWeight: 600, whiteSpace: "nowrap" }}>{brl((total * a.pct) / 100)}</span>
                    </li>
                ))}
            </ul>
            <Button label="Ver extrato" icon="pi pi-arrow-right" iconPos="right" outlined className="elev-btn-ghost" onClick={onVerExtrato} />
        </div>
    </Card>
);
