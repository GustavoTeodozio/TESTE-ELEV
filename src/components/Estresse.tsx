import { useMemo, useState } from "react";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { SelectButton } from "primereact/selectbutton";
import { Slider } from "primereact/slider";
import { Tag } from "primereact/tag";
import { brl } from "../data";
import { CENARIO_BASE, type Cenario, CUSTO_DIA, CUSTO_FINANCEIRO_TOTAL, OBRIGACAO_INVESTIDORES, type ResultadoVeiculo, simular, type Tipo } from "../operacao";
import { rolavel } from "./Tabelas";
import { Card } from "./ui";

type Alvo = "Todos" | Tipo;
const pct = (v: number, casas = 1) => `${(v * 100).toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas })}%`;
const sinal = (v: number) => (v > 0 ? "+" : v < 0 ? "−" : "") + brl(Math.abs(v));
const comSinal = (v: number, sufixo: string) => `${v > 0 ? "+" : ""}${v}${sufixo}`;

const Premissa = ({ id, rotulo, valor, ajuda, children }: { id: string; rotulo: string; valor: string; ajuda: string; children: React.ReactNode }) => (
    <div className="elev-premissa">
        <div className="elev-premissa-topo">
            <span id={id} className="elev-premissa-rotulo">
                {rotulo}
            </span>
            <strong className="elev-premissa-valor">{valor}</strong>
        </div>
        {children}
        <small className="elev-muted">{ajuda}</small>
    </div>
);

/** Barra horizontal centrada no zero: quanto cada premissa, sozinha, move o resultado. */
const Efeito = ({ rotulo, valor, maximo }: { rotulo: string; valor: number; maximo: number }) => {
    const largura = maximo ? (Math.abs(valor) / maximo) * 50 : 0;
    return (
        <div className="elev-efeito">
            <span className="elev-efeito-rotulo">{rotulo}</span>
            <div className="elev-efeito-trilho" aria-hidden="true">
                <span className="elev-efeito-zero" />
                <span className={`elev-efeito-barra ${valor < 0 ? "neg" : "pos"}`} style={valor < 0 ? { right: "50%", width: `${largura}%` } : { left: "50%", width: `${largura}%` }} />
            </div>
            <span className={`elev-efeito-valor ${valor < 0 ? "neg" : valor > 0 ? "pos" : ""}`}>{sinal(valor)}</span>
        </div>
    );
};

export const EstresseSimulador = () => {
    const [preco, setPreco] = useState(0);
    const [alvo, setAlvo] = useState<Alvo>("Todos");
    const [manut, setManut] = useState(0);
    const [dias, setDias] = useState(0);

    const { base, sim, efeitos } = useMemo(() => {
        const choque = preco ? [{ pct: preco / 100, ...(alvo === "Todos" ? {} : { tipo: alvo }) }] : [];
        const cenario: Cenario = { preco: choque, manutencao: manut / 100, diasExtras: dias };
        const base = simular(CENARIO_BASE);
        const sim = simular(cenario);
        const so = (c: Partial<Cenario>) => simular({ ...CENARIO_BASE, ...c }).resultado - base.resultado;
        return {
            base,
            sim,
            efeitos: [
                { rotulo: "Receita (preço de revenda)", valor: so({ preco: choque }) },
                { rotulo: "Custos de manutenção", valor: so({ manutencao: manut / 100 }) },
                { rotulo: "Tempo de inatividade", valor: so({ diasExtras: dias }) },
            ],
        };
    }, [preco, alvo, manut, dias]);

    const dif = sim.resultado - base.resultado;
    const maxEfeito = Math.max(...efeitos.map((e) => Math.abs(e.valor)), 1);
    const alterado = preco !== 0 || manut !== 0 || dias !== 0;
    const status = sim.cobreCustoTotal
        ? { sev: "success" as const, txt: "Cobre o custo total (investidores + rede)" }
        : sim.cobreInvestidores
          ? { sev: "warning" as const, txt: "Cobre só os 18% dos investidores" }
          : { sev: "danger" as const, txt: "Não cobre a remuneração dos investidores" };

    return (
        <Card
            title="Simulador de estresse da operação"
            actions={
                <Button
                    label="Restaurar"
                    icon="pi pi-refresh"
                    size="small"
                    outlined
                    className="elev-btn-ghost"
                    disabled={!alterado}
                    onClick={() => {
                        setPreco(0);
                        setManut(0);
                        setDias(0);
                        setAlvo("Todos");
                    }}
                />
            }
        >
            <p className="elev-muted" style={{ margin: "-6px 0 18px" }}>
                Ajuste as premissas da operação e veja como cada uma mexe no resultado projetado do ciclo de 6 meses.
            </p>
            <div className="elev-estresse">
                <div className="elev-estresse-controles">
                    <Premissa id="pr-preco" rotulo="Receita da operação (preço de revenda)" valor={comSinal(preco, "%")} ajuda="Variação no preço de venda dos veículos.">
                        <Slider value={preco} onChange={(e) => setPreco(e.value as number)} min={-30} max={20} step={1} aria-labelledby="pr-preco" />
                        <div className="elev-premissa-alvo">
                            <span className="elev-muted" id="pr-alvo">
                                Aplicar a
                            </span>
                            <SelectButton value={alvo} onChange={(e) => e.value && setAlvo(e.value as Alvo)} options={["Todos", "Elétrico", "Combustão"]} allowEmpty={false} aria-labelledby="pr-alvo" />
                        </div>
                    </Premissa>
                    <Premissa id="pr-manut" rotulo="Custos de manutenção" valor={comSinal(manut, "%")} ajuda="Preparação, peças e oficina até a revenda.">
                        <Slider value={manut} onChange={(e) => setManut(e.value as number)} min={-20} max={150} step={5} aria-labelledby="pr-manut" />
                    </Premissa>
                    <Premissa id="pr-dias" rotulo="Tempo de inatividade" valor={`+${dias} dias`} ajuda={`Dias extras parado em cada giro (pátio e seguro: ${brl(CUSTO_DIA)}/dia).`}>
                        <Slider value={dias} onChange={(e) => setDias(e.value as number)} min={0} max={90} step={5} aria-labelledby="pr-dias" />
                    </Premissa>
                </div>

                <div className="elev-card elev-estresse-resultado" aria-live="polite">
                    <div className="elev-kpi-label">Resultado projetado do ciclo</div>
                    <div className="elev-kpi-value" style={{ color: sim.resultado >= 0 ? "var(--elev-green)" : "var(--elev-red)" }}>
                        {brl(sim.resultado)}
                    </div>
                    <div className="elev-kpi-note">{alterado ? `${sinal(dif)} contra o cenário-base (${brl(base.resultado)})` : "Cenário-base"}</div>

                    <div className="elev-estresse-linha">
                        <span>Margem sobre o capital</span>
                        <strong>
                            {pct(sim.margem)}
                            {alterado && <span className="elev-muted"> (base {pct(base.margem)})</span>}
                        </strong>
                    </div>
                    <div className="elev-estresse-linha">
                        <span>Remuneração dos investidores</span>
                        <strong>{pct(OBRIGACAO_INVESTIDORES, 0)}</strong>
                    </div>
                    <div className="elev-estresse-linha">
                        <span>Custo total (investidores + rede)</span>
                        <strong>{pct(CUSTO_FINANCEIRO_TOTAL)}</strong>
                    </div>
                    <Tag severity={status.sev} value={status.txt} icon={sim.cobreInvestidores ? "pi pi-check" : "pi pi-exclamation-triangle"} style={{ alignSelf: "flex-start", marginTop: 4 }} />

                    <div className="elev-kpi-label" style={{ marginTop: 14 }}>
                        Efeito de cada premissa
                    </div>
                    {efeitos.map((e) => (
                        <Efeito key={e.rotulo} {...e} maximo={maxEfeito} />
                    ))}
                </div>
            </div>

            <DataTable responsiveLayout="stack" breakpoint="760px" value={sim.veiculos} pt={rolavel("Resultado por veículo")} dataKey="id" size="small" style={{ marginTop: 18 }}>
                <Column header="Veículo" body={(v: ResultadoVeiculo) => <span style={{ color: "var(--elev-text)", fontWeight: 500 }}>{`${v.marca} ${v.modelo}`}</span>} />
                <Column header="Tipo" body={(v: ResultadoVeiculo) => <Tag value={v.tipo} severity={v.tipo === "Elétrico" ? "info" : "secondary"} />} />
                <Column header="Giros no ciclo" align="right" body={(v: ResultadoVeiculo) => v.giros.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} />
                <Column header="Lucro por giro" align="right" body={(v: ResultadoVeiculo) => <span className={v.lucroGiro < 0 ? "elev-neg" : undefined}>{brl(v.lucroGiro)}</span>} />
                <Column header="Resultado no ciclo" align="right" body={(v: ResultadoVeiculo) => <strong className={v.resultado < 0 ? "elev-neg" : "elev-pos"}>{brl(v.resultado)}</strong>} />
            </DataTable>
            <p className="elev-muted" style={{ fontSize: 13, margin: "12px 0 0" }}>
                Premissa: a cada revenda o capital volta para um veículo equivalente. Valores fictícios, antes de tributos. A remuneração do contrato (até 3% a.m.) não muda com o cenário: o que muda é a
                folga da operação para pagá-la.
            </p>
        </Card>
    );
};
