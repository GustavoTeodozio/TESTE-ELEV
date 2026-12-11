import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import type { Aporte } from "../api/tipos";
import { brl, dataBR, NOME_CARTEIRA, PLANO } from "../data";
import { cicloBr, pctLote, useCarteira } from "../lotes";
import { KpiCard } from "./KpiCard";
import { rolavel } from "./Tabelas";

/*
 * Rentabilidade do investidor, mês a mês, a partir dos contratos (aportes):
 * cada contrato credita o rendimento fixo (3% do principal) no aniversário mensal do aporte, por 12 meses.
 */

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const ABREV = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

const deISO = (iso: string) => {
    const [a, m, d] = iso.split("-").map(Number) as [number, number, number];
    return new Date(a, m - 1, d);
};
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const somaMeses = (d: Date, m: number) => {
    const ultimo = new Date(d.getFullYear(), d.getMonth() + m + 1, 0).getDate();
    return new Date(d.getFullYear(), d.getMonth() + m, Math.min(d.getDate(), ultimo));
};
const chave = (d: Date) => d.getFullYear() * 12 + d.getMonth();
const doChave = (k: number) => new Date(Math.floor(k / 12), k % 12, 1);
export const nomeDoMes = (k: number) => {
    const d = doChave(k);
    return `${MESES[d.getMonth()]![0]!.toUpperCase()}${MESES[d.getMonth()]!.slice(1)} de ${d.getFullYear()}`;
};
const reais = (c: number) => brl(c / 100);

type Credito = { aporte: Aporte; n: number; data: Date; valor: number };

/** Todos os créditos mensais de todos os contratos (passados e futuros). */
const creditos = (aportes: Aporte[]): Credito[] =>
    aportes.flatMap((a) => Array.from({ length: a.prazoMeses }, (_, i) => ({ aporte: a, n: i + 1, data: somaMeses(deISO(a.dataAporte), i + 1), valor: a.rendimentoMensalCentavos })));

/** Meses que dá para escolher: do mês do primeiro aporte ao mês do último vencimento. */
export const mesesDisponiveis = (aportes: Aporte[], hoje = new Date()) => {
    if (!aportes.length) return { primeiro: chave(hoje), ultimo: chave(hoje), padrao: chave(hoje) };
    const primeiro = Math.min(...aportes.map((a) => chave(deISO(a.dataAporte))));
    const ultimo = Math.max(...aportes.map((a) => chave(deISO(a.vencimento))));
    return { primeiro, ultimo, padrao: Math.min(Math.max(chave(hoje), primeiro), ultimo) };
};

/** Seletor de mês em pílula (cabeçalho da Rentabilidade). */
export const SeletorMes = ({ mes, primeiro, ultimo, onMes }: { mes: number; primeiro: number; ultimo: number; onMes: (m: number) => void }) => (
    <div className="elev-seletor-mes" role="group" aria-label="Mês exibido">
        <Button icon="pi pi-angle-left" text rounded aria-label="Mês anterior" disabled={mes <= primeiro} onClick={() => onMes(mes - 1)} />
        <strong aria-live="polite">{nomeDoMes(mes)}</strong>
        <Button icon="pi pi-angle-right" text rounded aria-label="Próximo mês" disabled={mes >= ultimo} onClick={() => onMes(mes + 1)} />
    </div>
);

const baixar = (nome: string, conteudo: string, tipo: string) => {
    const url = URL.createObjectURL(new Blob(["﻿" + conteudo], { type: `${tipo};charset=utf-8` }));
    const a = document.createElement("a");
    a.href = url;
    a.download = nome;
    a.click();
    URL.revokeObjectURL(url);
};

type Lancamento = { id: string; data: Date; descricao: string; lote: string; valor: number; tipo: "rendimento" | "aporte" | "vencimento"; futuro: boolean };

export const Rentabilidade = ({ aportes, mes, hoje = new Date() }: { aportes: Aporte[]; mes: number; hoje?: Date }) => {
    const carteira = useCarteira();
    const todos = creditos(aportes);
    const doMes = (k: number) => todos.filter((c) => chave(c.data) === k);
    const credMes = doMes(mes).reduce((s, c) => s + c.valor, 0);
    const credAnterior = doMes(mes - 1).reduce((s, c) => s + c.valor, 0);
    const fimDoMes = new Date(doChave(mes).getFullYear(), doChave(mes).getMonth() + 1, 0);
    const limite = fimDoMes < hoje ? fimDoMes : hoje;
    const acumulado = todos.filter((c) => c.data <= limite).reduce((s, c) => s + c.valor, 0);
    const capitalNoMes = aportes.filter((a) => deISO(a.dataAporte) <= fimDoMes && deISO(a.vencimento) > doChave(mes)).reduce((s, a) => s + a.principalCentavos, 0);
    const primeiro = [...aportes].sort((a, b) => a.dataAporte.localeCompare(b.dataAporte))[0];
    const mesContrato = primeiro ? Math.min(PLANO.prazoMeses, Math.max(1, mes - chave(deISO(primeiro.dataAporte)))) : 0;
    const diferenca = credMes - credAnterior;
    const taxa = `${PLANO.remuneracaoInvestidorMes * 100}%`;

    // barras do ciclo: um mês por crédito, do primeiro ao último, com o rendimento acumulado até ali
    const { primeiro: k0, ultimo: k1 } = mesesDisponiveis(aportes, hoje);
    const barras: { k: number; acumulado: number; creditado: boolean }[] = [];
    let soma = 0;
    for (let k = k0 + 1; k <= k1; k++) {
        const v = doMes(k).reduce((s, c) => s + c.valor, 0);
        if (!v && !barras.length) continue;
        soma += v;
        barras.push({ k, acumulado: soma, creditado: doMes(k).every((c) => c.data <= hoje) && v > 0 });
    }
    const maior = Math.max(1, ...barras.map((b) => b.acumulado));

    const lancamentos: Lancamento[] = [
        ...doMes(mes).map((c) => ({
            id: `r-${c.aporte.id}-${c.n}`,
            data: c.data,
            descricao: `Rendimento do contrato de ${dataBR(c.aporte.dataAporte)} (${c.n}/${c.aporte.prazoMeses})`,
            lote: "Carteira coletiva",
            valor: c.valor,
            tipo: "rendimento" as const,
            futuro: c.data > hoje,
        })),
        ...aportes
            .filter((a) => chave(deISO(a.dataAporte)) === mes)
            .map((a) => ({ id: `a-${a.id}`, data: deISO(a.dataAporte), descricao: `Aporte — contrato de ${a.prazoMeses} meses`, lote: NOME_CARTEIRA, valor: a.principalCentavos, tipo: "aporte" as const, futuro: false })),
        ...aportes
            .filter((a) => chave(deISO(a.vencimento)) === mes)
            .map((a) => ({
                id: `v-${a.id}`,
                data: deISO(a.vencimento),
                descricao: `Vencimento do contrato de ${dataBR(a.dataAporte)}: principal restituído`,
                lote: "Carteira coletiva",
                valor: a.principalRestituidoCentavos,
                tipo: "vencimento" as const,
                futuro: deISO(a.vencimento) > hoje,
            })),
    ].sort((a, b) => +a.data - +b.data);

    const mudou: string[] = [];
    if (credMes) {
        const datas = Array.from(new Set(doMes(mes).map((c) => dataBR(iso(c.data)))));
        mudou.push(`${doMes(mes).some((c) => c.data > hoje) ? "Crédito previsto" : "Crédito"} de ${reais(credMes)} do rendimento do contrato em ${datas.join(", ")}.`);
    } else mudou.push("Nenhum rendimento creditado neste mês.");
    for (const a of aportes.filter((x) => chave(deISO(x.dataAporte)) === mes))
        mudou.push(`Novo aporte de ${reais(a.principalCentavos)}: contrato de ${a.prazoMeses} meses, até ${dataBR(a.vencimento)}.`);
    for (const a of aportes.filter((x) => chave(deISO(x.vencimento)) === mes)) mudou.push(`O contrato de ${dataBR(a.dataAporte)} vence em ${dataBR(a.vencimento)}, com o principal restituído.`);
    mudou.push(`Seu rendimento segue fixo em ${taxa} ao mês.`);

    const rotulo = nomeDoMes(mes);
    const arquivo = `${ABREV[doChave(mes).getMonth()]}-${doChave(mes).getFullYear()}`;
    const informe = () =>
        [
            `ELEV INVEST — Informe de rendimentos de ${rotulo} (demonstrativo)`,
            "",
            ...doMes(mes).map((c) => `${dataBR(iso(c.data))}  Contrato de ${dataBR(c.aporte.dataAporte)} (${c.n}/${c.aporte.prazoMeses})  ${reais(c.valor)}${c.data > hoje ? "  (a creditar)" : ""}`),
            "",
            `Total do mês: ${reais(credMes)}`,
            `Acumulado no contrato: ${reais(acumulado)}`,
            "",
            `Rendimento fixo de ${taxa} ao mês, juros simples, contrato de ${PLANO.prazoMeses} meses. Ambiente de simulação.`,
        ].join("\n");
    const relatorio = () =>
        [
            `ELEV INVEST — Relatório da carteira coletiva (${NOME_CARTEIRA})`,
            "",
            ...(carteira.lotes.length
                ? [`Ciclo ${cicloBr(carteira.ciclo!)}`, ...carteira.lotes.map((l) => `${l.codigo.padEnd(16)} ${l.rotulo.padEnd(12)} ${pctLote(l.percentualBps).padStart(6)}`)]
                : ["A carteira do ciclo ainda está sendo montada."]),
            "",
            "Seu rendimento não depende do resultado de cada lote: é fixo pelo contrato.",
        ].join("\n");
    const csv = () =>
        ["Data;Descricao;Lote;Valor", ...lancamentos.map((l) => [dataBR(iso(l.data)), l.descricao, l.lote, (l.valor / 100).toFixed(2).replace(".", ",")].join(";"))].join("\n");

    return (
        <>
            <section aria-label="Indicadores" className="elev-row elev-kpis elev-kpis-visao elev-kpis-rent">
                <KpiCard
                    label="Resultado do mês (você)"
                    value={`${credMes ? "+ " : ""}${reais(credMes)}`}
                    icon="pi pi-chart-line"
                    tone="green"
                    contexto={capitalNoMes ? `${taxa} sobre ${reais(capitalNoMes)}` : "sem contrato no mês"}
                />
                <KpiCard
                    label="Contra o mês anterior"
                    value={diferenca === 0 ? "igual" : `${diferenca > 0 ? "+" : "−"} ${reais(Math.abs(diferenca))}`}
                    icon="pi pi-arrows-h"
                    contexto="rendimento fixo do contrato"
                />
                <KpiCard label="Acumulado no contrato" value={reais(acumulado)} icon="pi pi-wallet" tone="blue" contexto={primeiro ? `mês ${mesContrato} de ${PLANO.prazoMeses}` : "sem aporte ainda"} />
                <KpiCard
                    label="Carteira coletiva"
                    value={carteira.lotes.length ? `${carteira.lotes.length} lotes` : "em montagem"}
                    icon="pi pi-th-large"
                    contexto={carteira.lotes.length ? carteira.lotes.map((l) => l.tipo).join(", ").replace(/, ([^,]*)$/, " e $1") : "lotes do ciclo"}
                />
            </section>

            <div className="elev-row elev-rent-linha">
                <section className="elev-card" aria-labelledby="titulo-mes-a-mes">
                    <div className="elev-card-head">
                        <h2 className="elev-card-title" id="titulo-mes-a-mes">
                            Rendimento mês a mês
                        </h2>
                        <span className="elev-muted elev-card-sub">Ciclo de {PLANO.prazoMeses} meses do contrato</span>
                    </div>
                    {barras.length ? (
                        <>
                            <ol className="elev-barras" aria-label="Rendimento acumulado por mês">
                                {barras.map((b) => (
                                    <li key={b.k} className={`${b.creditado ? "is-creditado" : ""}${b.k === mes ? " is-atual" : ""}`}>
                                        <span className="elev-barra" style={{ height: `${Math.max(6, (b.acumulado / maior) * 100)}%` }} aria-hidden="true" />
                                        <span className="elev-barra-rotulo" aria-hidden="true">
                                            {ABREV[doChave(b.k).getMonth()]}
                                        </span>
                                        <span className="p-hidden-accessible">
                                            {nomeDoMes(b.k)}: {reais(b.acumulado)} acumulados{b.creditado ? "" : " (a creditar)"}
                                        </span>
                                    </li>
                                ))}
                            </ol>
                            <p className="elev-legenda-barras" aria-hidden="true">
                                <span className="is-creditado">Creditado</span>
                                <span>A creditar</span>
                            </p>
                        </>
                    ) : (
                        <p className="elev-muted">Os créditos aparecem aqui depois do primeiro aporte.</p>
                    )}
                </section>
                <section className="elev-card" aria-labelledby="titulo-o-que-mudou">
                    <h2 className="elev-card-title" id="titulo-o-que-mudou">
                        O que mudou
                    </h2>
                    <ul className="elev-lista elev-o-que-mudou">
                        {mudou.map((f) => (
                            <li key={f}>{f}</li>
                        ))}
                    </ul>
                </section>
            </div>

            <div className="elev-row elev-rent-linha">
                <section className="elev-card" aria-labelledby="titulo-lancamentos">
                    <h2 className="elev-card-title" id="titulo-lancamentos">
                        Lançamentos que explicam o resultado
                    </h2>
                    <DataTable value={lancamentos} dataKey="id" size="small" responsiveLayout="stack" breakpoint="760px" pt={rolavel(`Lançamentos de ${rotulo}`)} emptyMessage="Nenhum lançamento neste mês.">
                        <Column header="Data" body={(l: Lancamento) => dataBR(iso(l.data))} />
                        <Column header="Descrição" body={(l: Lancamento) => <strong className="elev-forte">{l.descricao}</strong>} />
                        <Column header="Lote" body={(l: Lancamento) => <span className="elev-valor-ouro elev-peso-normal">{l.lote}</span>} />
                        <Column
                            header="Sua parte"
                            body={(l: Lancamento) =>
                                l.tipo === "rendimento" ? (
                                    <span className="elev-valor-ganho">
                                        + {reais(l.valor)}
                                        {l.futuro && <span className="elev-muted elev-peso-normal"> (a creditar)</span>}
                                    </span>
                                ) : (
                                    <span className="elev-forte">{reais(l.valor)}</span>
                                )
                            }
                        />
                    </DataTable>
                </section>
                <section className="elev-card" aria-labelledby="titulo-documentos">
                    <h2 className="elev-card-title" id="titulo-documentos">
                        Documentos e comunicados
                    </h2>
                    <ul className="elev-docs elev-docs-rent">
                        <li>
                            <button type="button" className="elev-doc" onClick={() => baixar(`informe-rendimentos-${arquivo}.txt`, informe(), "text/plain")}>
                                <i className="pi pi-file" aria-hidden="true" />
                                <span>Informe de rendimentos — {rotulo.toLowerCase()}</span>
                            </button>
                        </li>
                        <li>
                            <button type="button" className="elev-doc" onClick={() => baixar("relatorio-carteira-coletiva.txt", relatorio(), "text/plain")}>
                                <i className="pi pi-file" aria-hidden="true" />
                                <span>Relatório da carteira coletiva</span>
                            </button>
                        </li>
                        <li>
                            <button type="button" className="elev-doc" onClick={() => baixar(`lancamentos-${arquivo}.csv`, csv(), "text/csv")}>
                                <i className="pi pi-file" aria-hidden="true" />
                                <span>Lançamentos do mês (CSV)</span>
                            </button>
                        </li>
                    </ul>
                </section>
            </div>
        </>
    );
};
