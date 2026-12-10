import { useEffect, useMemo, useState } from "react";
import { Message } from "primereact/message";
import { Button } from "primereact/button";
import { Calendar } from "primereact/calendar";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Dialog } from "primereact/dialog";
import { InputNumber } from "primereact/inputnumber";
import { Tag } from "primereact/tag";
import { api, dataBr, ErroApi, reais } from "../api/cliente";
import type { Aporte as AporteApi } from "../api/tipos";
import { useApi } from "../api/useApi";
import { brl, calcularAporte, PLANO } from "../data";
import { rolavel } from "./Tabelas";
import { Card } from "./ui";

const toISO = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** Soma meses sem "transbordar": 31/01 + 1 mês = 28/02 (ou 29/02), não 03/03. */
const somaMeses = (d: Date, m: number) => {
    const ultimoDia = new Date(d.getFullYear(), d.getMonth() + m + 1, 0).getDate();
    return new Date(d.getFullYear(), d.getMonth() + m, Math.min(d.getDate(), ultimoDia));
};

/** Aportes simulados do investidor (guardados no servidor, ligados a ele e ao consultor captador). */
export const AportesCard = ({ pedidoAbrir = false, onPedidoAtendido }: { pedidoAbrir?: boolean; onPedidoAtendido?: () => void }) => {
    const lista = useApi(() => api<{ itens: AporteApi[] }>("GET", "/aportes").then((r) => r.itens));
    const aportes = lista.dados ?? [];
    const [aberto, setAberto] = useState(false);

    // "Invista aqui" da barra superior pede para abrir o formulário
    useEffect(() => {
        if (!pedidoAbrir) return;
        setAberto(true);
        onPedidoAtendido?.();
    }, [pedidoAbrir, onPedidoAtendido]);

    const totais = aportes.reduce((t, a) => ({ capital: t.capital + a.principalCentavos, rendimento: t.rendimento + a.rendimentoTotalCentavos }), { capital: 0, rendimento: 0 });

    return (
        <Card
            title="Aportes cadastrados"
            actions={<Button label="Invista aqui" icon="pi pi-plus" size="small" className="elev-btn-light" onClick={() => setAberto(true)} />}
        >
            {lista.erro && <Message severity="error" text={lista.erro} style={{ marginBottom: 12 }} />}
            {aportes.length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
                    <Tag value={`${aportes.length} aporte${aportes.length > 1 ? "s" : ""}`} severity="secondary" />
                    <Tag value={`Capital: ${reais(totais.capital)}`} severity="info" />
                    <Tag value={`Remuneração prevista: ${reais(totais.rendimento)}`} severity="success" />
                </div>
            )}
            <DataTable
                responsiveLayout="stack"
                breakpoint="760px"
                value={aportes}
                loading={lista.carregando && !lista.dados}
                pt={rolavel("Aportes cadastrados")}
                dataKey="id"
                size="small"
                emptyMessage="Nenhum aporte cadastrado. Use “Invista aqui” para registrar o primeiro."
            >
                <Column header="Data" body={(a: AporteApi) => <span style={{ color: "var(--elev-text)", fontWeight: 500 }}>{dataBr(a.dataAporte)}</span>} />
                <Column header="Vencimento" body={(a: AporteApi) => dataBr(a.vencimento)} />
                <Column header="Valor" align="right" body={(a: AporteApi) => reais(a.principalCentavos)} />
                <Column header="Remuneração no contrato" align="right" body={(a: AporteApi) => reais(a.rendimentoTotalCentavos)} />
                <Column header="Total no vencimento" align="right" body={(a: AporteApi) => reais(a.totalNoVencimentoCentavos)} />
            </DataTable>
            <p className="elev-muted" style={{ fontSize: 13, margin: "12px 0 0" }}>
                Aportes simulados, ligados à sua conta e ao seu consultor. Ambiente de simulação: nenhum valor é cobrado ou pago.
            </p>

            <NovoAporteDialog
                visible={aberto}
                onHide={() => setAberto(false)}
                onSalvo={() => {
                    setAberto(false);
                    void lista.recarregar();
                }}
            />
        </Card>
    );
};

const NovoAporteDialog = ({ visible, onHide, onSalvo }: { visible: boolean; onHide: () => void; onSalvo: () => void }) => {
    const [valor, setValor] = useState<number | null>(null);
    const [data, setData] = useState<Date | null>(new Date());
    const [tentou, setTentou] = useState(false);
    const [enviando, setEnviando] = useState(false);
    const [erroServidor, setErroServidor] = useState<string | null>(null);

    const calc = useMemo(() => calcularAporte(valor ?? 0, null), [valor]);
    const vencimento = data ? somaMeses(data, PLANO.prazoMeses) : null;

    const erros = {
        valor: !valor || valor <= 0 ? "Informe o valor do aporte." : valor < PLANO.aporteMinimo ? `O aporte mínimo é de ${brl(PLANO.aporteMinimo)}.` : "",
        data: !data ? "Informe a data do aporte." : "",
    };
    const valido = !Object.values(erros).some(Boolean);

    const limpar = () => {
        setValor(null);
        setData(new Date());
        setTentou(false);
        setErroServidor(null);
    };

    const salvar = async () => {
        setTentou(true);
        if (!valido || !data || !valor) return;
        setEnviando(true);
        setErroServidor(null);
        try {
            await api("POST", "/aportes", { valorCentavos: Math.round(valor * 100), dataAporte: toISO(data) });
            limpar();
            onSalvo();
        } catch (e) {
            setErroServidor(e instanceof ErroApi ? Object.values(e.campos)[0] ?? e.message : "Não foi possível cadastrar o aporte.");
        } finally {
            setEnviando(false);
        }
    };

    const erro = (campo: string, msg: string) =>
        tentou &&
        msg && (
            <small id={`${campo}-erro`} role="alert" style={{ color: "var(--elev-red)" }}>
                {msg}
            </small>
        );
    /** Marca o campo como inválido também para leitores de tela e liga a mensagem de erro a ele. */
    const a11y = (campo: string, msg: string, ajuda?: string) => (tentou && msg ? { "aria-invalid": true, "aria-describedby": [ajuda, `${campo}-erro`].filter(Boolean).join(" ") } : {});

    return (
        <Dialog
            header="Invista aqui"
            visible={visible}
            onHide={() => {
                limpar();
                onHide();
            }}
            style={{ width: "min(760px, 95vw)" }}
            footer={
                <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                    <Button label="Cancelar" text onClick={() => (limpar(), onHide())} />
                    <Button label="Cadastrar aporte" className="elev-btn-light" icon="pi pi-check" loading={enviando} onClick={salvar} />
                </div>
            }
        >
            <div className="elev-row" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 24 }}>
                {/* formulário */}
                <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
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
                            pt={{ input: { root: { "aria-describedby": "ap-valor-ajuda", ...a11y("ap-valor", erros.valor, "ap-valor-ajuda") } } } as object}
                        />
                        <small id="ap-valor-ajuda" className="elev-muted">
                            Mínimo de {brl(PLANO.aporteMinimo)}.
                        </small>
                        {erro("ap-valor", erros.valor)}
                    </div>
                    <div className="elev-field">
                        <label htmlFor="ap-data">Data do aporte</label>
                        <Calendar inputId="ap-data" value={data} onChange={(e) => setData((e.value as Date) ?? null)} dateFormat="dd/mm/yy" showIcon invalid={tentou && !!erros.data} pt={{ input: { root: a11y("ap-data", erros.data) } } as object} />
                        {erro("ap-data", erros.data)}
                    </div>
                </div>

                {/* prévia do contrato */}
                <div className="elev-card" style={{ background: "var(--elev-card-2)", display: "flex", flexDirection: "column", gap: 12 }}>
                    <div className="elev-kpi-label">Prévia do contrato</div>
                    <Linha rotulo="Prazo" valor={`${PLANO.prazoMeses} meses${vencimento ? ` • vence ${vencimento.toLocaleDateString("pt-BR")}` : ""}`} />
                    <Linha rotulo="Remuneração mensal (3% a.m.)" valor={brl(calc.remuneracaoMensal)} />
                    <Linha rotulo={`Remuneração no contrato (${PLANO.remuneracaoInvestidorMes * 100 * PLANO.prazoMeses}%)`} valor={brl(calc.remuneracaoTotal)} />
                    <Linha rotulo="Principal a restituir no vencimento" valor={brl(valor ?? 0)} />

                    <div style={{ borderTop: "1px solid var(--elev-border)", paddingTop: 10 }}>
                        <Linha rotulo="Total a receber no vencimento" valor={brl((valor ?? 0) + calc.remuneracaoTotal)} forte />
                    </div>
                </div>
            </div>
            {erroServidor && <Message severity="error" text={erroServidor} style={{ marginTop: 16, width: "100%" }} />}
            <p className="elev-muted" style={{ fontSize: 12, margin: "16px 0 0" }}>
                Contrato de {PLANO.prazoMeses} meses, 3% a.m. em juros simples e principal restituído no vencimento. Hipóteses não validadas: a própria proposta
                condiciona qualquer captação a parecer jurídico independente (Lei 6.385/1976, art. 2º, IX).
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
