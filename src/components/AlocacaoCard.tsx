import { MeterGroup } from "primereact/metergroup";
import { Skeleton } from "primereact/skeleton";
import { brl, NOME_CARTEIRA } from "../data";
import { cicloBr, pctLote, TIPOS_LOTE, useCarteira } from "../lotes";
import { LoteIcone } from "./LoteIcone";
import { Card } from "./ui";

/** Alocação da carteira nos lotes do ciclo vigente (abertos pelo administrador). `total` é o capital aportado, em reais. */
export const AlocacaoCard = ({ total }: { total: number }) => {
    const { ciclo, lotes, carregando } = useCarteira();
    return (
        <Card title="Carteira" className="elev-card-carteira">
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <div className="elev-muted" style={{ fontSize: 13, marginTop: -8 }}>
                    {NOME_CARTEIRA}
                    {ciclo && lotes.length > 0 && ` · ciclo ${cicloBr(ciclo)}`}
                </div>
                {carregando ? (
                    <Skeleton height="180px" />
                ) : lotes.length === 0 ? (
                    <p className="elev-muted" style={{ margin: 0 }}>
                        A carteira do ciclo está sendo montada. Os lotes aparecem aqui assim que forem abertos.
                    </p>
                ) : (
                    <>
                        <MeterGroup
                            values={lotes.map((l) => ({ label: l.codigo, value: l.percentualBps / 100, color: TIPOS_LOTE[l.tipo].cor }))}
                            labelList={() => null}
                            pt={{ root: { "aria-label": "Alocação da carteira por lote" } as object }}
                        />
                        <ul className="elev-lotes">
                            {lotes.map((l) => (
                                <li key={l.id} className="elev-lote">
                                    <span className="elev-lote-icone" aria-hidden="true">
                                        <LoteIcone lote={l.codigo} />
                                    </span>
                                    <span style={{ flex: 1, minWidth: 0 }}>
                                        <span className="elev-lote-nome">
                                            <span className="elev-lote-cor" style={{ background: TIPOS_LOTE[l.tipo].cor }} aria-hidden="true" />
                                            {l.codigo}
                                        </span>
                                        <span className="elev-muted elev-lote-ativo">{l.rotulo}</span>
                                    </span>
                                    <span className="elev-lote-valor">
                                        <strong>{brl((total * l.percentualBps) / 10_000)}</strong>
                                        <span className="elev-muted">{pctLote(l.percentualBps)} da carteira</span>
                                    </span>
                                </li>
                            ))}
                        </ul>
                    </>
                )}
            </div>
        </Card>
    );
};
