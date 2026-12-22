import { type FormEvent, useRef, useState } from "react";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Dropdown } from "primereact/dropdown";
import { InputNumber } from "primereact/inputnumber";
import { InputText } from "primereact/inputtext";
import { Message } from "primereact/message";
import { api, dataBr, ErroApi, reais } from "../api/cliente";
import { type Aporte, type Comissao, type Conta, descreverTaxa, NOME_POSICAO, type Posicao } from "../api/tipos";
import { useApi } from "../api/useApi";
import { KpiCard } from "../components/KpiCard";
import { BotoesContrato } from "../components/MeusInvestimentos";
import { rolavel } from "../components/Tabelas";
import { baixarArquivo } from "../pdf";

const chaveMes = (iso: string) => {
    const [a, m] = iso.split("-").map(Number) as [number, number];
    return a * 12 + m - 1;
};
const mesAtual = (hoje = new Date()) => hoje.getFullYear() * 12 + hoje.getMonth();

/** O que a comissão paga no mês corrente: a parcela inicial (aporte do mês) ou a parcela mensal do contrato em curso. */
const devidoNoMes = (a: Aporte, c: Comissao, mes = mesAtual()) => {
    if (a.status === "aguardando_pagamento") return 0; // sem pagamento confirmado, sem comissão
    const ini = chaveMes(a.dataAporte);
    if (ini === mes) return c.parcelaInicialCentavos;
    return mes > ini && mes - ini <= a.prazoMeses ? (c.parcelasMensaisCentavos[mes - ini - 1] ?? 0) : 0;
};

const POSICAO_CLASSE: Record<Posicao, string> = { captador: "elev-valor-ganho", ascendente_1: "elev-valor-ouro", ascendente_2: "elev-forte" };

const csv = (linhas: (string | number)[][]) => linhas.map((l) => l.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(";")).join("\r\n");
const valorCsv = (centavos: number) => (centavos / 100).toFixed(2).replace(".", ",");

/** Botão do cabeçalho: baixa em CSV o que cada beneficiário recebe neste mês, aporte por aporte. */
export const BotaoExportarPagamentos = () => {
    const [gerando, setGerando] = useState(false);
    const exportar = async () => {
        setGerando(true);
        try {
            const { itens } = await api<{ itens: Aporte[] }>("GET", "/aportes");
            const linhas = itens.flatMap((a) =>
                (a.comissoes ?? [])
                    .map((c) => ({ c, valor: devidoNoMes(a, c) }))
                    .filter(({ valor }) => valor > 0)
                    .map(({ c, valor }) => [c.beneficiarioNome, NOME_POSICAO[c.posicao], a.investidorNome, dataBr(a.dataAporte), valorCsv(a.principalCentavos), valorCsv(valor)]),
            );
            const conteudo = csv([["Beneficiário", "Posição", "Investidor", "Data do aporte", "Aporte (R$)", "A pagar no mês (R$)"], ...linhas]);
            baixarArquivo(`pagamentos-comissoes-${new Date().toISOString().slice(0, 7)}.csv`, new Blob(["﻿" + conteudo], { type: "text/csv;charset=utf-8" }));
        } finally {
            setGerando(false);
        }
    };
    return <Button label="Exportar pagamentos" icon="pi pi-download" outlined className="elev-btn-ouro elev-btn-acao" loading={gerando} onClick={() => void exportar()} />;
};

/** Distribuição de um aporte: quem recebe, a parcela inicial, a mensal e o total do contrato. */
const DistribuicaoAporte = ({ aporte }: { aporte: Aporte }) => {
    const linhas = aporte.comissoes ?? [];
    const titulo = `${aporte.investidorNome} • ${reais(aporte.principalCentavos)}`;
    return (
        <section className="elev-card elev-distribuicao" aria-label={`Distribuição: ${titulo}`}>
            <div className="elev-card-head">
                <div>
                    <h2 className="elev-card-title">{titulo}</h2>
                    <p className="elev-muted elev-card-sub">
                        Aporte em {dataBr(aporte.dataAporte)} · rendimento de {reais(aporte.rendimentoMensalCentavos)} por mês ·{" "}
                        {aporte.captadorNome ? `executivo ${aporte.captadorNome}` : "direto ELEV, sem indicador (sem comissão)"}
                    </p>
                </div>
            </div>
            <DataTable value={linhas} dataKey="posicao" className="elev-table" size="small" emptyMessage="Sem beneficiários: aporte direto com a ELEV." pt={rolavel(`Comissões do aporte de ${aporte.investidorNome}`)}>
                <Column header="Beneficiário" body={(c: Comissao) => <span className="elev-forte">{c.beneficiarioNome}</span>} />
                <Column header="Posição" body={(c: Comissao) => <span className={POSICAO_CLASSE[c.posicao]}>{NOME_POSICAO[c.posicao]}</span>} />
                <Column header="Taxa" body={(c: Comissao) => descreverTaxa(c)} />
                <Column header="Inicial" body={(c: Comissao) => (c.parcelaInicialCentavos ? reais(c.parcelaInicialCentavos) : "—")} />
                <Column header="Mensal" body={(c: Comissao) => <span className="elev-valor-ganho">{reais(c.parcelasMensaisCentavos[0] ?? c.parcelaMensalCentavos)}</span>} />
                <Column header={`Total (${aporte.prazoMeses} meses)`} body={(c: Comissao) => <strong className="elev-forte">{reais(c.totalCentavos)}</strong>} />
            </DataTable>
            <p className="elev-distribuicao-totais">
                <span>
                    Total da rede: <strong className="elev-forte">{reais(aporte.totalRedeCentavos ?? 0)}</strong>
                </span>
                <span>
                    Rendimento do investidor: <strong className="elev-valor-ouro">{reais(aporte.rendimentoTotalCentavos)}</strong>
                </span>
            </p>
            <p className="elev-muted elev-letra-miuda">
                No vencimento ({dataBr(aporte.vencimento)}), o investidor recebe {reais(aporte.rendimentoTotalCentavos)} de rendimento + {reais(aporte.principalRestituidoCentavos)} de
                principal = {reais(aporte.totalNoVencimentoCentavos)}.
            </p>
        </section>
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
    const [escolhido, setEscolhido] = useState<string | null>(null);
    const naoPagos = useApi(() => api<{ itens: Aporte[] }>("GET", "/aportes?naoPagos=1"));
    const [verNaoPagos, setVerNaoPagos] = useState(false);
    const recarregarTudo = async () => {
        await Promise.all([aportes.recarregar(), naoPagos.recarregar()]);
    };

    const itens = aportes.dados?.itens ?? [];
    const aberto = itens.find((a) => a.id === escolhido) ?? itens[0];
    const mes = mesAtual();
    const aPagar = itens.reduce((s, a) => s + (a.comissoes ?? []).reduce((t, c) => t + devidoNoMes(a, c, mes), 0), 0);
    const doMes = itens.filter((a) => a.status !== "aguardando_pagamento" && chaveMes(a.dataAporte) === mes);
    const semComissao = itens.filter((a) => !a.captadorNome).length;

    const simular = async (e: FormEvent) => {
        e.preventDefault();
        setEnviando(true);
        setErro(null);
        setErros({});
        try {
            const novo = await api<Aporte>("POST", "/aportes", { investidorId, valorCentavos: Math.round((valor ?? 0) * 100), dataAporte: data });
            setEscolhido(novo.id);
            void aportes.recarregar();
        } catch (err) {
            if (err instanceof ErroApi) {
                setErros(err.campos);
                setErro(err.message);
            } else setErro("Não foi possível lançar o aporte.");
        } finally {
            setEnviando(false);
        }
    };

    return (
        <>
            <section aria-label="Indicadores de comissões" className="elev-row elev-kpis elev-kpis-visao elev-kpis-comissoes">
                <KpiCard label="A pagar este mês" value={aportes.dados ? reais(aPagar) : "…"} icon="pi pi-wallet" tone="green" contexto="comissões de toda a rede" />
                <KpiCard
                    label="Aportes no mês"
                    value={aportes.dados ? String(doMes.length) : "…"}
                    icon="pi pi-calendar"
                    contexto={`${reais(doMes.reduce((s, a) => s + a.principalCentavos, 0))} captados`}
                />
                <KpiCard label="Aportes sem comissão" value={aportes.dados ? String(semComissao) : "…"} icon="pi pi-building" contexto="direto ELEV" />
                <KpiCard label="Modelo vigente" value="20 · 15 · 10" icon="pi pi-percentage" contexto="% do rendimento" />
            </section>

            <div className="elev-row elev-comissoes-linha">
                <section className="elev-card elev-simular" aria-labelledby="titulo-simular">
                    <h2 className="elev-card-title" id="titulo-simular">
                        Lançar aporte
                    </h2>
                    <form onSubmit={simular} noValidate className="elev-simular-form">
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
                                itemTemplate={(c: Conta) => `${c.nome} • executivo: ${c.indicadorNome ?? "direto ELEV"}`}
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
                        <Button type="submit" label="Lançar" className="elev-btn-light elev-btn-neon" loading={enviando} />
                    </form>
                    {erro && <Message severity="error" text={erro} className="elev-msg-bloco" />}
                    <div className="elev-regra-atual">
                        <p className="elev-eyebrow-ouro elev-regra-titulo">Regra atual</p>
                        <p>
                            <strong className="elev-valor-ganho">Executivo:</strong> 5% do aporte uma vez + 20% do rendimento mensal
                        </p>
                        <p>
                            <strong className="elev-valor-ouro">1º ascendente:</strong> 2% do aporte uma vez + 15% do rendimento mensal
                        </p>
                        <p>
                            <strong className="elev-forte">2º ascendente:</strong> 1% do aporte uma vez + 10% do rendimento mensal
                        </p>
                        <p className="elev-muted">
                            Rendimento do investidor: 3% ao mês por 12 meses. Ascendentes ausentes são omitidos; investidor direto ELEV não gera comissão. Aportes antigos seguem
                            o Modelo A.
                        </p>
                    </div>
                </section>

                {aberto ? (
                    <DistribuicaoAporte aporte={aberto} />
                ) : (
                    <section className="elev-card" aria-label="Distribuição">
                        <p className="elev-vazio">{aportes.carregando ? "Carregando…" : "Nenhum aporte ainda. Lance um ao lado."}</p>
                    </section>
                )}
            </div>

            {aportes.erro && <Message severity="error" text={aportes.erro} />}
            <section className="elev-card" aria-labelledby="titulo-aportes-registrados">
                <h2 className="elev-card-title" id="titulo-aportes-registrados">
                    Aportes registrados
                </h2>
                <DataTable
                    value={itens}
                    loading={aportes.carregando}
                    dataKey="id"
                    className="elev-table"
                    size="small"
                    responsiveLayout="stack"
                    breakpoint="760px"
                    emptyMessage="Nenhum aporte ainda."
                    pt={rolavel("Tabela de aportes registrados")}
                >
                    <Column header="Investidor" body={(a: Aporte) => <span className="elev-forte">{a.investidorNome}</span>} />
                    <Column header="Aporte" body={(a: Aporte) => reais(a.principalCentavos)} />
                    <Column header="Data" body={(a: Aporte) => dataBr(a.dataAporte)} />
                    <Column header="Executivo" body={(a: Aporte) => a.captadorNome ?? <span className="elev-valor-ouro">Direto ELEV</span>} />
                    <Column header="Comissão no ciclo" body={(a: Aporte) => <strong className="elev-forte">{a.captadorNome ? reais(a.totalRedeCentavos ?? 0) : "Sem comissão"}</strong>} />
                    <Column header="Pagamento" body={(a: Aporte) => <PagamentoDoAporte a={a} onMudou={recarregarTudo} />} />
                    <Column header="Contrato" body={(a: Aporte) => <ContratoDoAporte a={a} onMudou={aportes.recarregar} />} />
                    <Column
                        header={<span className="p-hidden-accessible">Ações</span>}
                        body={(a: Aporte) => (
                            <Button
                                label="Ver"
                                size="small"
                                outlined
                                className="elev-btn-ghost"
                                aria-label={`Ver distribuição do aporte de ${a.investidorNome} • ${reais(a.principalCentavos)}`}
                                aria-pressed={aberto?.id === a.id}
                                onClick={() => setEscolhido(a.id)}
                            />
                        )}
                    />
                </DataTable>
            </section>

            <section className="elev-card elev-nao-pagos" aria-labelledby="titulo-nao-pagos">
                <div className="elev-card-head">
                    <div>
                        <h2 className="elev-card-title" id="titulo-nao-pagos">
                            Não pagos ({naoPagos.dados ? naoPagos.dados.itens.length : "…"})
                        </h2>
                        <p className="elev-muted elev-card-sub">
                            Aportes marcados como "Não foi pago" ou revertidos. Não rendem, não geram comissão e não aparecem para o investidor. "Desfazer" volta o aporte para
                            Aguardando.
                        </p>
                    </div>
                    <Button
                        type="button"
                        label={verNaoPagos ? "Esconder" : "Mostrar"}
                        icon={verNaoPagos ? "pi pi-chevron-up" : "pi pi-chevron-down"}
                        size="small"
                        outlined
                        className="elev-btn-ghost"
                        aria-expanded={verNaoPagos}
                        aria-controls="lista-nao-pagos"
                        onClick={() => setVerNaoPagos((v) => !v)}
                    />
                </div>
                {verNaoPagos && (
                    <div id="lista-nao-pagos">
                        {naoPagos.erro && <Message severity="error" text={naoPagos.erro} />}
                        <DataTable
                            value={naoPagos.dados?.itens ?? []}
                            loading={naoPagos.carregando}
                            dataKey="id"
                            className="elev-table"
                            size="small"
                            responsiveLayout="stack"
                            breakpoint="760px"
                            emptyMessage="Nenhum aporte marcado como não pago."
                            pt={rolavel("Tabela de aportes não pagos")}
                        >
                            <Column header="Investidor" body={(a: Aporte) => <span className="elev-forte">{a.investidorNome}</span>} />
                            <Column header="Aporte" body={(a: Aporte) => reais(a.principalCentavos)} />
                            <Column header="Data" body={(a: Aporte) => dataBr(a.dataAporte)} />
                            <Column header="Executivo" body={(a: Aporte) => a.captadorNome ?? <span className="elev-valor-ouro">Direto ELEV</span>} />
                            <Column header={<span className="p-hidden-accessible">Ações</span>} body={(a: Aporte) => <DesfazerNaoPago a={a} onMudou={recarregarTudo} />} />
                        </DataTable>
                    </div>
                )}
            </section>
        </>
    );
};

/** Volta um aporte "não pago" para "Aguardando". */
const DesfazerNaoPago = ({ a, onMudou }: { a: Aporte; onMudou: () => Promise<void> }) => {
    const [enviando, setEnviando] = useState(false);
    const [erro, setErro] = useState<string | null>(null);
    const desfazer = async () => {
        setEnviando(true);
        setErro(null);
        try {
            await api("POST", `/admin/aportes/${a.id}/desfazer-nao-pago`);
            await onMudou();
        } catch (e) {
            setErro(e instanceof ErroApi ? e.message : "Não foi possível desfazer.");
            setEnviando(false);
        }
    };
    return (
        <span className="elev-contrato-botoes">
            <Button
                label="Desfazer"
                icon="pi pi-undo"
                size="small"
                outlined
                className="elev-btn-acao"
                loading={enviando}
                aria-label={`Desfazer: voltar o aporte de ${a.investidorNome} • ${reais(a.principalCentavos)} para aguardando pagamento`}
                onClick={() => void desfazer()}
            />
            {erro && (
                <small className="elev-erro-campo" role="alert">
                    {erro}
                </small>
            )}
        </span>
    );
};

/**
 * Status do pagamento do aporte. "Confirmar pagamento" ativa o aporte (passa a render e a gerar comissão).
 * "Não foi pago" tira o aporte das listas; no confirmado à mão, o mesmo vira "Reverter". O pago online não se reverte.
 */
const PagamentoDoAporte = ({ a, onMudou }: { a: Aporte; onMudou: () => Promise<void> }) => {
    const [enviando, setEnviando] = useState(false);
    const [erro, setErro] = useState<string | null>(null);
    const [perguntando, setPerguntando] = useState(false);
    const rotulo = `${a.investidorNome} • ${reais(a.principalCentavos)}`;
    const aguardando = a.status === "aguardando_pagamento";

    const confirmar = async () => {
        setEnviando(true);
        setErro(null);
        try {
            await api("POST", `/admin/aportes/${a.id}/confirmar-pagamento`);
            await onMudou();
        } catch (e) {
            setErro(e instanceof ErroApi ? e.message : "Não foi possível confirmar.");
        } finally {
            setEnviando(false);
        }
    };
    const marcarNaoPago = async () => {
        setEnviando(true);
        setErro(null);
        try {
            await api("POST", `/admin/aportes/${a.id}/nao-pago`);
            await onMudou(); // a linha sai da tabela
        } catch (e) {
            setErro(e instanceof ErroApi ? e.message : "Não foi possível marcar.");
            setEnviando(false);
            setPerguntando(false);
        }
    };
    const mensagemErro = erro && (
        <small className="elev-erro-campo" role="alert">
            {erro}
        </small>
    );

    if (perguntando)
        return (
            <span className="elev-contrato-botoes" role="group" aria-label={`Confirmar que o aporte de ${rotulo} não foi pago`}>
                <span className="elev-muted">{aguardando ? "Não foi pago?" : "Reverter? Rendimento e comissões deste aporte deixam de contar."}</span>
                <Button label="Sim, tirar da lista" size="small" severity="danger" loading={enviando} aria-label={`Sim, o aporte de ${rotulo} não foi pago`} onClick={() => void marcarNaoPago()} />
                <Button label="Cancelar" size="small" outlined className="elev-btn-ghost" disabled={enviando} onClick={() => setPerguntando(false)} />
            </span>
        );

    if (!aguardando) {
        const p = a.pagamento;
        if (!p)
            return (
                <span className="elev-contrato-botoes">
                    <span className="elev-pilula is-ativo">Confirmado</span>
                    <Button
                        label="Reverter"
                        icon="pi pi-undo"
                        size="small"
                        text
                        className="elev-btn-ghost"
                        aria-label={`Reverter: o aporte de ${rotulo} não foi pago`}
                        onClick={() => setPerguntando(true)}
                    />
                    {mensagemErro}
                </span>
            );
        const via = p.metodo === "pix" ? "Pix" : p.metodo === "credit_card" ? "cartão" : null;
        // pago a mais = cartão parcelado com juros (os juros são da pessoa; o aporte conta pelo valor original)
        const comJuros = p.valorPagoCentavos !== null && p.valorPagoCentavos > a.principalCentavos;
        return (
            <span className="elev-contrato-botoes">
                <span className="elev-pilula is-ativo" title={comJuros ? `Pago ${reais(p.valorPagoCentavos!)} com os juros do parcelamento` : undefined}>
                    {via ? `Pago via ${via}` : "Pago online"}
                </span>
                {p.comprovanteUrl && (
                    <a className="elev-link" href={p.comprovanteUrl} target="_blank" rel="noopener noreferrer" aria-label={`Ver comprovante do aporte de ${rotulo} (abre em nova aba)`}>
                        Ver comprovante
                    </a>
                )}
            </span>
        );
    }
    return (
        <span className="elev-contrato-botoes">
            <span className="elev-pilula is-ouro">Aguardando</span>
            <Button
                label="Confirmar pagamento"
                size="small"
                className="elev-btn-neon"
                loading={enviando}
                aria-label={`Confirmar pagamento do aporte de ${rotulo}`}
                onClick={() => void confirmar()}
            />
            <Button
                label="Não foi pago"
                size="small"
                outlined
                className="elev-btn-ghost"
                disabled={enviando}
                aria-label={`Marcar que o aporte de ${rotulo} não foi pago`}
                onClick={() => setPerguntando(true)}
            />
            {mensagemErro}
        </span>
    );
};

/** Contrato do aporte: baixar o gerado e o assinado, e anexar o PDF assinado. */
const ContratoDoAporte = ({ a, onMudou }: { a: Aporte; onMudou: () => Promise<void> }) => {
    const arquivo = useRef<HTMLInputElement>(null);
    const [enviando, setEnviando] = useState(false);
    const [erro, setErro] = useState<string | null>(null);
    const anexar = async (f: File | undefined) => {
        if (!f) return;
        setEnviando(true);
        setErro(null);
        try {
            const form = new FormData();
            form.append("documento", f);
            await api("POST", `/admin/aportes/${a.id}/contrato-assinado`, form);
            await onMudou();
        } catch (e) {
            setErro(e instanceof ErroApi ? (Object.values(e.campos)[0] ?? e.message) : "Não foi possível anexar.");
        } finally {
            setEnviando(false);
            if (arquivo.current) arquivo.current.value = "";
        }
    };
    const rotulo = `${a.investidorNome} • ${reais(a.principalCentavos)}`;
    return (
        <span className="elev-contrato-botoes">
            <BotoesContrato a={a} />
            <input
                ref={arquivo}
                type="file"
                accept="application/pdf"
                className="p-hidden-accessible"
                tabIndex={-1}
                aria-hidden="true"
                onChange={(e) => void anexar(e.target.files?.[0])}
                data-testid={`anexar-${a.id}`}
            />
            <Button
                label={a.contratoAssinadoEm ? "Trocar assinado" : "Anexar assinado"}
                icon="pi pi-upload"
                size="small"
                outlined
                className="elev-btn-acao"
                loading={enviando}
                aria-label={`${a.contratoAssinadoEm ? "Trocar" : "Anexar"} contrato assinado (PDF) do aporte de ${rotulo}`}
                onClick={() => arquivo.current?.click()}
            />
            {erro && (
                <small className="elev-erro-campo" role="alert">
                    {erro}
                </small>
            )}
        </span>
    );
};
