import { MeterGroup } from "primereact/metergroup";
import { alocacao, brl, NOME_CARTEIRA } from "../data";
import { LoteIcone } from "./LoteIcone";
import { Card } from "./ui";

/** Alocação da carteira em lotes; os percentuais vêm de `alocacao` (data.ts). `total` é o capital aportado, em reais. */
export const AlocacaoCard = ({ total }: { total: number }) => (
    <Card title="Carteira" className="elev-card-carteira">
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div className="elev-muted" style={{ fontSize: 13, marginTop: -8 }}>
                {NOME_CARTEIRA}
            </div>
            <MeterGroup values={alocacao.map((a) => ({ label: a.lote, value: a.pct, color: a.color }))} labelList={() => null} pt={{ root: { "aria-label": "Alocação da carteira por lote" } as object }} />
            <span className="elev-muted" style={{ fontSize: 11, marginTop: -8 }}>
                Percentuais de exemplo
            </span>
            <ul className="elev-lotes">
                {alocacao.map((a) => (
                    <li key={a.lote} className="elev-lote">
                        <span className="elev-lote-icone" aria-hidden="true">
                            <LoteIcone lote={a.lote} />
                        </span>
                        <span style={{ flex: 1, minWidth: 0 }}>
                            <span className="elev-lote-nome">
                                <span className="elev-lote-cor" style={{ background: a.color }} aria-hidden="true" />
                                {a.lote}
                            </span>
                            <span className="elev-muted elev-lote-ativo">{a.label}</span>
                        </span>
                        <span className="elev-lote-valor">
                            <strong>{brl((total * a.pct) / 100)}</strong>
                            <span className="elev-muted">{a.pct}% da carteira</span>
                        </span>
                    </li>
                ))}
            </ul>
        </div>
    </Card>
);
