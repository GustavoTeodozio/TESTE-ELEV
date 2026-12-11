import { useState } from "react";
import { Button } from "primereact/button";
import { InputNumber } from "primereact/inputnumber";
import { brl, PLANO } from "../data";

const MINIMO = PLANO.aporteMinimo;
const PRESETS = [MINIMO, 5_000, 10_000, 50_000];
/** Rentabilidade fixa do contrato: 3% a.m. (só exibida, não editável). */
const TAXA = PLANO.remuneracaoInvestidorMes;
const MESES = PLANO.prazoMeses;

/** Simulador: quanto um aporte rende em 12 meses (juros simples, crédito mensal). */
export const Simulador = ({ onInvestir }: { onInvestir?: (valor: number) => void }) => {
    const [aporte, setAporte] = useState<number>(10_000);
    const abaixoDoMinimo = aporte < MINIMO;
    // abaixo do mínimo a projeção usa o mínimo: o contrato não aceita valores menores
    const base = Math.max(aporte, MINIMO);
    const mensal = base * TAXA;
    const total = base + mensal * MESES;
    // barras: hoje (só o aporte) e cada mês do contrato; o último é o vencimento
    const barras = Array.from({ length: MESES + 1 }, (_, i) => base + mensal * i);

    return (
        <div className="elev-row elev-simulador">
            <section className="elev-card elev-simulador-entrada" aria-labelledby="titulo-simulador">
                <h2 className="elev-card-title" id="titulo-simulador">
                    Quanto você quer investir?
                </h2>
                <div className="elev-field">
                    <label htmlFor="aporte" className="p-hidden-accessible">
                        Valor do aporte
                    </label>
                    <InputNumber
                        inputId="aporte"
                        value={aporte}
                        onValueChange={(e) => setAporte(e.value ?? 0)}
                        mode="currency"
                        currency="BRL"
                        locale="pt-BR"
                        min={0}
                        invalid={abaixoDoMinimo}
                        className="elev-valor-grande elev-valor-enorme"
                        pt={{ input: { root: { "aria-describedby": "aporte-ajuda", "aria-invalid": abaixoDoMinimo || undefined } } } as object}
                    />
                    <small id="aporte-ajuda" className={abaixoDoMinimo ? "elev-erro-campo" : "elev-muted"} role={abaixoDoMinimo ? "alert" : undefined}>
                        {abaixoDoMinimo ? `O aporte mínimo é de ${brl(MINIMO)}. A projeção usa o mínimo.` : `Mínimo de ${brl(MINIMO)}`}
                    </small>
                </div>
                <div className="elev-sugestoes" role="group" aria-label="Valores sugeridos">
                    {PRESETS.map((v) => (
                        <button key={v} type="button" className={`elev-sugestao${aporte === v ? " is-ativa" : ""}`} aria-pressed={aporte === v} onClick={() => setAporte(v)}>
                            {brl(v).replace(",00", "")}
                        </button>
                    ))}
                </div>
                <dl className="elev-previa elev-simulador-regras">
                    <div>
                        <dt>Rendimento</dt>
                        <dd>
                            <i className="pi pi-lock" aria-hidden="true" /> {(TAXA * 100).toLocaleString("pt-BR")}% ao mês (fixo)
                        </dd>
                    </div>
                    <div>
                        <dt>Prazo do contrato</dt>
                        <dd>{MESES} meses</dd>
                    </div>
                    <div>
                        <dt>Juros</dt>
                        <dd>Simples, crédito mensal</dd>
                    </div>
                </dl>
                {onInvestir && <Button label="Investir esse valor" className="elev-btn-light elev-btn-largo" disabled={abaixoDoMinimo} onClick={() => onInvestir(base)} />}
            </section>

            <section className="elev-card elev-simulador-resultado" aria-label="Resultado da simulação">
                <div className="elev-simulador-kpis">
                    <div>
                        <span className="elev-kpi-label">Crédito mensal</span>
                        <strong className="elev-kpi-value elev-valor-ganho">{brl(mensal)}</strong>
                    </div>
                    <div>
                        <span className="elev-kpi-label">Rendimento em {MESES} meses</span>
                        <strong className="elev-kpi-value">{brl(mensal * MESES)}</strong>
                    </div>
                    <div>
                        <span className="elev-kpi-label">Total no vencimento</span>
                        <strong className="elev-kpi-value elev-valor-ouro">{brl(total)}</strong>
                    </div>
                </div>
                <ol className="elev-barras elev-barras-simulador" aria-label={`Projeção de ${brl(base)} por ${MESES} meses`}>
                    {barras.map((v, i) => (
                        // altura cresce em linha reta: juros simples, o mesmo crédito todo mês
                        <li key={i} className={i === 0 ? "is-hoje" : i === MESES ? "is-final" : "is-creditado"}>
                            <span className="elev-barra" style={{ height: `${40 + (60 * i) / MESES}%` }} aria-hidden="true" />
                            <span className="elev-barra-rotulo" aria-hidden="true">
                                {i === 0 ? "Hoje" : i}
                            </span>
                            <span className="p-hidden-accessible">
                                {i === 0 ? "Hoje" : `Mês ${i}`}: {brl(v)}
                            </span>
                        </li>
                    ))}
                </ol>
                <p className="elev-muted elev-letra-miuda">Simulação ilustrativa, antes de tributos. O valor final é o do contrato gerado no aporte.</p>
            </section>
        </div>
    );
};
