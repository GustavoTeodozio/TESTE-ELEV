import { useEffect, useMemo, useState } from "react";
import { Button } from "primereact/button";
import { Calendar } from "primereact/calendar";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Dialog } from "primereact/dialog";
import { Dropdown } from "primereact/dropdown";
import { InputNumber } from "primereact/inputnumber";
import { InputText } from "primereact/inputtext";
import { Tag } from "primereact/tag";
import { type Aporte, brl, calcularAporte, consultores, dataBR, PLANO } from "../data";
import { rolavel } from "./Tabelas";
import { Card } from "./ui";

const STORAGE_KEY = "elev:aportes";

const toISO = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** Soma meses sem "transbordar": 31/08 + 6 meses = 28/02 (ou 29/02), não 03/03. */
const somaMeses = (d: Date, m: number) => {
    const ultimoDia = new Date(d.getFullYear(), d.getMonth() + m + 1, 0).getDate();
    return new Date(d.getFullYear(), d.getMonth() + m, Math.min(d.getDate(), ultimoDia));
};
const nomeConsultor = (id: string) => consultores.find((c) => c.id === id)?.nome ?? id;

/** Lista de aportes cadastrados (guardada no navegador) e botão para cadastrar um novo. */
export const AportesCard = ({ pedidoAbrir = false, onPedidoAtendido }: { pedidoAbrir?: boolean; onPedidoAtendido?: () => void }) => {
    const [aportes, setAportes] = useState<Aporte[]>(() => {
        try {
            return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]") as Aporte[];
        } catch {
            return [];
        }
    });
    const [aberto, setAberto] = useState(false);

    useEffect(() => localStorage.setItem(STORAGE_KEY, JSON.stringify(aportes)), [aportes]);
    // "Novo aporte" da barra superior pede para abrir o formulário
    useEffect(() => {
        if (!pedidoAbrir) return;
        setAberto(true);
        onPedidoAtendido?.();
    }, [pedidoAbrir, onPedidoAtendido]);

    const totais = useMemo(
        () =>
            aportes.reduce(
                (t, a) => {
                    const c = calcularAporte(a.valor, a.captadorId);
                    return { capital: t.capital + a.valor, custo: t.custo + c.custoFinanceiro };
                },
                { capital: 0, custo: 0 },
            ),
        [aportes],
    );

    return (
        <Card
            title="Aportes cadastrados"
            actions={<Button label="Novo aporte" icon="pi pi-plus" size="small" className="elev-btn-light" onClick={() => setAberto(true)} />}
        >
            {aportes.length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
                    <Tag value={`${aportes.length} aporte${aportes.length > 1 ? "s" : ""}`} severity="secondary" />
                    <Tag value={`Capital: ${brl(totais.capital)}`} severity="info" />
                    <Tag value={`Custo financeiro previsto: ${brl(totais.custo)}`} severity="warning" />
                </div>
            )}
            <DataTable responsiveLayout="stack" breakpoint="760px" value={aportes} pt={rolavel("Aportes cadastrados")} dataKey="id" size="small" emptyMessage="Nenhum aporte cadastrado. Use “Novo aporte” para registrar o primeiro.">
                <Column field="investidor" header="Investidor" body={(a: Aporte) => <span style={{ color: "var(--elev-text)", fontWeight: 500 }}>{a.investidor}</span>} />
                <Column header="Captador" body={(a: Aporte) => nomeConsultor(a.captadorId)} />
                <Column header="Data" body={(a: Aporte) => dataBR(a.data)} />
                <Column header="Vencimento" body={(a: Aporte) => dataBR(a.vencimento)} />
                <Column header="Valor" align="right" body={(a: Aporte) => brl(a.valor)} />
                <Column header="Remuneração (18%)" align="right" body={(a: Aporte) => brl(calcularAporte(a.valor, a.captadorId).remuneracaoTotal)} />
                <Column header="Comissões" align="right" body={(a: Aporte) => brl(calcularAporte(a.valor, a.captadorId).totalRede)} />
                <Column
                    header=""
                    align="right"
                    body={(a: Aporte) => (
                        <Button
                            icon="pi pi-trash"
                            text
                            rounded
                            severity="danger"
                            aria-label={`Excluir aporte de ${a.investidor}`}
                            onClick={() => setAportes((l) => l.filter((x) => x.id !== a.id))}
                        />
                    )}
                />
            </DataTable>
            <p className="elev-muted" style={{ fontSize: 13, margin: "12px 0 0" }}>
                Registros de simulação, salvos apenas neste navegador. Nenhum valor é cobrado ou pago.
            </p>

            <NovoAporteDialog
                visible={aberto}
                onHide={() => setAberto(false)}
                onSalvar={(a) => {
                    setAportes((l) => [a, ...l]);
                    setAberto(false);
                }}
            />
        </Card>
    );
};

const NovoAporteDialog = ({ visible, onHide, onSalvar }: { visible: boolean; onHide: () => void; onSalvar: (a: Aporte) => void }) => {
    const [investidor, setInvestidor] = useState("");
    const [valor, setValor] = useState<number | null>(null);
    const [data, setData] = useState<Date | null>(new Date());
    const [captadorId, setCaptadorId] = useState<string | null>(null);
    const [tentou, setTentou] = useState(false);

    const calc = useMemo(() => calcularAporte(valor ?? 0, captadorId), [valor, captadorId]);
    const vencimento = data ? somaMeses(data, PLANO.prazoMeses) : null;

    const erros = {
        investidor: !investidor.trim() ? "Informe o nome do investidor." : "",
        valor: !valor || valor <= 0 ? "Informe um valor maior que zero." : "",
        data: !data ? "Informe a data do aporte." : "",
        captador: !captadorId ? "Selecione o consultor captador." : "",
    };
    const valido = !Object.values(erros).some(Boolean);

    const limpar = () => {
        setInvestidor("");
        setValor(null);
        setData(new Date());
        setCaptadorId(null);
        setTentou(false);
    };

    const salvar = () => {
        setTentou(true);
        if (!valido || !data || !captadorId || !valor) return;
        onSalvar({
            id: crypto.randomUUID(),
            investidor: investidor.trim(),
            captadorId,
            valor,
            data: toISO(data),
            vencimento: toISO(somaMeses(data, PLANO.prazoMeses)),
        });
        limpar();
    };

    const erro = (campo: string, msg: string) =>
        tentou &&
        msg && (
            <small id={`${campo}-erro`} role="alert" style={{ color: "var(--elev-red)" }}>
                {msg}
            </small>
        );
    /** Marca o campo como inválido também para leitores de tela e liga a mensagem de erro a ele. */
    const a11y = (campo: string, msg: string) => (tentou && msg ? { "aria-invalid": true, "aria-describedby": `${campo}-erro` } : {});

    return (
        <Dialog
            header="Novo aporte"
            visible={visible}
            onHide={() => {
                limpar();
                onHide();
            }}
            style={{ width: "min(760px, 95vw)" }}
            footer={
                <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                    <Button label="Cancelar" text onClick={() => (limpar(), onHide())} />
                    <Button label="Cadastrar aporte" className="elev-btn-light" icon="pi pi-check" onClick={salvar} />
                </div>
            }
        >
            <div className="elev-row" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 24 }}>
                {/* formulário */}
                <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                    <div className="elev-field">
                        <label htmlFor="ap-investidor">Investidor</label>
                        <InputText id="ap-investidor" value={investidor} onChange={(e) => setInvestidor(e.target.value)} invalid={tentou && !!erros.investidor} {...a11y("ap-investidor", erros.investidor)} />
                        {erro("ap-investidor", erros.investidor)}
                    </div>
                    <div className="elev-field">
                        <label htmlFor="ap-valor">Valor do aporte</label>
                        <InputNumber
                            inputId="ap-valor"
                            value={valor}
                            onValueChange={(e) => setValor(e.value ?? null)}
                            mode="currency"
                            currency="BRL"
                            locale="pt-BR"
                            min={0}
                            invalid={tentou && !!erros.valor}
                            pt={{ input: { root: a11y("ap-valor", erros.valor) } } as object}
                        />
                        {erro("ap-valor", erros.valor)}
                    </div>
                    <div className="elev-field">
                        <label htmlFor="ap-data">Data do aporte</label>
                        <Calendar inputId="ap-data" value={data} onChange={(e) => setData((e.value as Date) ?? null)} dateFormat="dd/mm/yy" showIcon invalid={tentou && !!erros.data} pt={{ input: { root: a11y("ap-data", erros.data) } } as object} />
                        {erro("ap-data", erros.data)}
                    </div>
                    <div className="elev-field">
                        <label htmlFor="ap-captador">Consultor captador</label>
                        <Dropdown
                            inputId="ap-captador"
                            value={captadorId}
                            onChange={(e) => setCaptadorId(e.value)}
                            options={consultores.map((c) => ({ label: `${c.nome} • Nível ${c.nivel}`, value: c.id }))}
                            placeholder="Selecione"
                            invalid={tentou && !!erros.captador}
                            pt={{ input: a11y("ap-captador", erros.captador), select: { "aria-hidden": true } } as object}
                        />
                        {erro("ap-captador", erros.captador)}
                    </div>
                </div>

                {/* prévia do contrato */}
                <div className="elev-card" style={{ background: "var(--elev-card-2)", display: "flex", flexDirection: "column", gap: 12 }}>
                    <div className="elev-kpi-label">Prévia do contrato</div>
                    <Linha rotulo="Prazo" valor={`${PLANO.prazoMeses} meses${vencimento ? ` • vence ${vencimento.toLocaleDateString("pt-BR")}` : ""}`} />
                    <Linha rotulo="Remuneração mensal (3% a.m.)" valor={brl(calc.remuneracaoMensal)} />
                    <Linha rotulo="Remuneração no ciclo (18%)" valor={brl(calc.remuneracaoTotal)} />
                    <Linha rotulo="Principal a restituir no vencimento" valor={brl(valor ?? 0)} />

                    <div className="elev-kpi-label" style={{ marginTop: 8 }}>
                        Comissões geradas na rede
                    </div>
                    {calc.comissoes.length === 0 ? (
                        <span className="elev-muted" style={{ fontSize: 13 }}>
                            Selecione o captador para ver a distribuição.
                        </span>
                    ) : (
                        calc.comissoes.map((c) => <Linha key={c.tipo} rotulo={`${c.consultor} • ${c.tipo}`} valor={brl(c.valor)} />)
                    )}

                    <div style={{ borderTop: "1px solid var(--elev-border)", paddingTop: 10, display: "flex", flexDirection: "column", gap: 6 }}>
                        <Linha rotulo="Total da rede" valor={brl(calc.totalRede)} forte />
                        <Linha rotulo="Custo financeiro total" valor={brl(calc.custoFinanceiro)} forte />
                    </div>
                </div>
            </div>
            <p className="elev-muted" style={{ fontSize: 12, margin: "16px 0 0" }}>
                Parâmetros da proposta “Modelo A revisado” (30/11/2026). Hipóteses não validadas: a própria proposta condiciona qualquer captação a parecer
                jurídico independente (Lei 6.385/1976, art. 2º, IX).
            </p>
        </Dialog>
    );
};

const Linha = ({ rotulo, valor, forte = false }: { rotulo: string; valor: string; forte?: boolean }) => (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 14 }}>
        <span className={forte ? undefined : "elev-muted"} style={forte ? { fontWeight: 600 } : undefined}>
            {rotulo}
        </span>
        <span style={{ fontWeight: forte ? 700 : 500, color: forte ? "var(--elev-green)" : undefined, whiteSpace: "nowrap" }}>{valor}</span>
    </div>
);
