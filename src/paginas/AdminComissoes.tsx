import { type FormEvent, useState } from "react";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Dropdown } from "primereact/dropdown";
import { InputNumber } from "primereact/inputnumber";
import { InputText } from "primereact/inputtext";
import { Message } from "primereact/message";
import { api, dataBr, ErroApi, reais } from "../api/cliente";
import { type Aporte, type Comissao, type Conta, descreverTaxa, NOME_POSICAO } from "../api/tipos";
import { useApi } from "../api/useApi";
import { rolavel } from "../components/Tabelas";
import { Card } from "../components/ui";

/** Distribuição de um aporte: parcela inicial, uma parcela por mês do contrato e total por beneficiário. */
const TabelaComissoes = ({ aporte }: { aporte: Aporte }) => {
    const linhas = aporte.comissoes ?? [];
    const meses = Array.from({ length: aporte.prazoMeses }, (_, i) => i + 1);
    return (
        <DataTable value={linhas} dataKey="posicao" className="elev-table" size="small" emptyMessage="Sem beneficiários." pt={rolavel(`Comissões do aporte de ${aporte.investidorNome}`)}>
            <Column header="Beneficiário" field="beneficiarioNome" />
            <Column header="Posição" body={(c: Comissao) => NOME_POSICAO[c.posicao]} />
            <Column header="Taxa" body={(c: Comissao) => descreverTaxa(c)} />
            <Column header="Inicial" body={(c: Comissao) => reais(c.parcelaInicialCentavos)} />
            {meses.map((m) => (
                <Column key={m} header={`Mês ${m}`} body={(c: Comissao) => reais(c.parcelasMensaisCentavos[m - 1] ?? 0)} />
            ))}
            <Column header="Total" body={(c: Comissao) => <strong>{reais(c.totalCentavos)}</strong>} />
        </DataTable>
    );
};

export const AdminComissoes = () => {
    const aportes = useApi(() => api<{ itens: Aporte[] }>("GET", "/aportes"));
    const contas = useApi(() => api<{ itens: Conta[] }>("GET", "/admin/contas"));
    const investidores = (contas.dados?.itens ?? []).filter((c) => c.perfil === "usuario" && c.status === "ativo");

    const [investidorId, setInvestidorId] = useState<string | null>(null);
    const [valor, setValor] = useState<number | null>(100000);
    const [data, setData] = useState(new Date().toISOString().slice(0, 10));
    const [erros, setErros] = useState<Record<string, string>>({});
    const [erro, setErro] = useState<string | null>(null);
    const [enviando, setEnviando] = useState(false);

    const simular = async (e: FormEvent) => {
        e.preventDefault();
        setEnviando(true);
        setErro(null);
        setErros({});
        try {
            await api("POST", "/aportes", { investidorId, valorCentavos: Math.round((valor ?? 0) * 100), dataAporte: data });
            void aportes.recarregar();
        } catch (err) {
            if (err instanceof ErroApi) {
                setErros(err.campos);
                setErro(err.message);
            } else setErro("Não foi possível simular.");
        } finally {
            setEnviando(false);
        }
    };

    return (
        <>
            <Card title="Simular aporte">
                <p className="elev-muted" style={{ marginTop: -6 }}>
                    Contrato de 12 meses. Investidor: 3% a.m. de juros simples sobre o principal. Rede, sobre o rendimento mensal do investidor: captador 5% do aporte
                    uma vez + 20% do rendimento; ascendente imediato 15% do rendimento; 2º ascendente 10% do rendimento. Ascendentes ausentes são omitidos; investidor
                    sem consultor (direto ELEV) não gera comissão. Aportes antigos seguem o Modelo A.
                </p>
                <form onSubmit={simular} noValidate className="elev-form-linha">
                    <div className="elev-field">
                        <label htmlFor="sim-investidor">Investidor</label>
                        <Dropdown
                            inputId="sim-investidor"
                            value={investidorId}
                            options={investidores}
                            optionLabel="nome"
                            optionValue="id"
                            onChange={(e) => setInvestidorId(e.value)}
                            placeholder="Escolha"
                            filter
                            pt={{ select: { "aria-hidden": true } } as object}
                            invalid={!!erros.investidorId}
                            itemTemplate={(c: Conta) => `${c.nome} • captador: ${c.indicadorNome ?? "direto ELEV"}`}
                        />
                        {erros.investidorId && <small className="elev-erro-campo">{erros.investidorId}</small>}
                    </div>
                    <div className="elev-field">
                        <label htmlFor="sim-valor">Valor (R$)</label>
                        <InputNumber inputId="sim-valor" value={valor} onValueChange={(e) => setValor(e.value ?? null)} mode="currency" currency="BRL" locale="pt-BR" min={0} invalid={!!erros.valorCentavos} />
                        {erros.valorCentavos && <small className="elev-erro-campo">{erros.valorCentavos}</small>}
                    </div>
                    <div className="elev-field">
                        <label htmlFor="sim-data">Data do aporte</label>
                        <InputText id="sim-data" type="date" value={data} onChange={(e) => setData(e.target.value)} invalid={!!erros.dataAporte} />
                        {erros.dataAporte && <small className="elev-erro-campo">{erros.dataAporte}</small>}
                    </div>
                    <Button type="submit" label="Simular" icon="pi pi-calculator" className="elev-btn-light" loading={enviando} />
                </form>
                {erro && <Message severity="error" text={erro} className="elev-msg-bloco" />}
            </Card>

            {aportes.erro && <Message severity="error" text={aportes.erro} />}
            {aportes.dados?.itens.length === 0 && <p className="elev-muted">Nenhum aporte simulado ainda.</p>}
            {aportes.dados?.itens.map((a) => (
                <Card key={a.id} title={`${a.investidorNome} • ${reais(a.principalCentavos)}`}>
                    <p className="elev-muted" style={{ marginTop: -6 }}>
                        Aporte em {dataBr(a.dataAporte)}, vencimento {dataBr(a.vencimento)} • {a.captadorNome ? `captador ${a.captadorNome}` : "direto ELEV, sem consultor (sem comissão)"} • investidor recebe {reais(a.rendimentoTotalCentavos)} de rendimento +{" "}
                        {reais(a.principalRestituidoCentavos)} de principal = <strong>{reais(a.totalNoVencimentoCentavos)}</strong>
                    </p>
                    <TabelaComissoes aporte={a} />
                    <p className="elev-total-rede">
                        Total da rede: <strong>{reais(a.totalRedeCentavos ?? 0)}</strong>
                    </p>
                </Card>
            ))}
        </>
    );
};
