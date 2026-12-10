import { useEffect, useRef } from "react";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Tag } from "primereact/tag";
import { brl, meses } from "../data";
import { type Categoria, comunicadosDoMes, doMes, ehResultado, type Lancamento, MESES_LONGOS, PARTICIPACAO, resultadoCarteira, suaParte } from "../operacao";
import { rolavel } from "./Tabelas";
import { Card } from "./ui";

const sinal = (v: number) => (v > 0 ? "+" : v < 0 ? "−" : "") + brl(Math.abs(v));
const corCategoria: Record<Categoria, "success" | "danger" | "warning" | "info" | "secondary"> = {
    "Venda de veículo": "success",
    "Ajuste a mercado": "danger",
    "Preparação e manutenção": "warning",
    Inatividade: "warning",
    "Despesas operacionais": "secondary",
    Capital: "info",
};
const inicioMinusculo = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

const baixar = (nome: string, conteudo: string, tipo: string) => {
    const url = URL.createObjectURL(new Blob(["﻿" + conteudo], { type: `${tipo};charset=utf-8` }));
    const a = document.createElement("a");
    a.href = url;
    a.download = nome;
    a.click();
    URL.revokeObjectURL(url);
};

/** O que mudou: frases curtas montadas a partir dos lançamentos do mês. */
const resumoDoMes = (mes: number): string[] => {
    const lancs = doMes(mes).filter(ehResultado);
    if (!lancs.length) return ["Mês de compra e preparação dos primeiros veículos. Nenhum resultado apurado ainda."];
    const atual = suaParte(resultadoCarteira(mes));
    const anterior = mes > 0 ? suaParte(resultadoCarteira(mes - 1)) : 0;
    const vendas = lancs.filter((l) => l.categoria === "Venda de veículo");
    const maiorCusto = [...lancs].sort((a, b) => a.valor - b.valor)[0];
    const frases = [`Resultado de ${sinal(atual)} para você, ${atual >= anterior ? "acima" : "abaixo"} do mês anterior (${sinal(anterior)}).`];
    if (vendas.length) frases.push(`${vendas.length} ${vendas.length > 1 ? "revendas" : "revenda"} no mês, somando ${sinal(vendas.reduce((s, l) => s + l.valor, 0))} na carteira.`);
    if (maiorCusto && maiorCusto.valor < 0) frases.push(`Maior impacto negativo: ${inicioMinusculo(maiorCusto.descricao)} (${sinal(maiorCusto.valor)}).`);
    return frases;
};

const relatorio = (mes: number) => {
    const nome = `${MESES_LONGOS[mes]}/2026`;
    const lancs = doMes(mes);
    return [
        `ELEV INVEST — Fechamento de ${nome} (demonstrativo)`,
        "",
        `Resultado da carteira coletiva: ${brl(resultadoCarteira(mes))}`,
        `Sua parte (${PARTICIPACAO * 100}%): ${brl(suaParte(resultadoCarteira(mes)))}`,
        "",
        "O que mudou",
        ...resumoDoMes(mes).map((f) => `- ${f}`),
        "",
        "Lançamentos",
        ...lancs.map((l) => `${l.data}  ${l.categoria.padEnd(24)} ${brl(l.valor).padStart(14)}  ${l.descricao}`),
        "",
        "Comunicados",
        ...(comunicadosDoMes(mes).length ? comunicadosDoMes(mes).map((c) => `${c.data} — ${c.titulo}: ${c.texto}`) : ["Nenhum comunicado no período."]),
        "",
        "Dados fictícios. Remuneração do contrato de até 3% a.m., juros simples, prazo fixo de 12 meses.",
    ].join("\n");
};

const csv = (mes: number) =>
    ["Data;Categoria;Descricao;Valor carteira;Sua parte", ...doMes(mes).map((l) => [l.data, l.categoria, l.descricao, l.valor, ehResultado(l) ? suaParte(l.valor) : 0].join(";"))].join("\n");

export const FechamentoMensal = ({ mes, onMes, destaque }: { mes: number; onMes: (m: number) => void; destaque?: string | null }) => {
    const ref = useRef<HTMLDivElement>(null);
    const lancs = doMes(mes);
    const carteira = resultadoCarteira(mes);
    const voce = suaParte(carteira);
    const anterior = mes > 0 ? suaParte(resultadoCarteira(mes - 1)) : null;
    const coms = comunicadosDoMes(mes);
    const rotulo = `${MESES_LONGOS[mes]![0]!.toUpperCase()}${MESES_LONGOS[mes]!.slice(1)} de 2026`;
    const curto = `${meses[mes]}-2026`;

    // quando o assistente aponta um lançamento, rola até ele
    useEffect(() => {
        if (!destaque) return;
        const t = setTimeout(() => {
            const alvo = ref.current?.querySelector(".elev-linha-destaque") ?? ref.current;
            alvo?.scrollIntoView({ behavior: "smooth", block: "center" });
        }, 80);
        return () => clearTimeout(t);
    }, [destaque, mes]);

    return (
        <div ref={ref}>
            <Card
                title="Fechamento mensal"
                actions={
                    <div className="elev-mes-nav">
                        <Button icon="pi pi-angle-left" text rounded aria-label="Mês anterior" disabled={mes === 0} onClick={() => onMes(mes - 1)} />
                        <strong aria-live="polite">{rotulo}</strong>
                        <Button icon="pi pi-angle-right" text rounded aria-label="Próximo mês" disabled={mes === meses.length - 1} onClick={() => onMes(mes + 1)} />
                    </div>
                }
            >
                <div className="elev-fechamento-kpis">
                    <div>
                        <div className="elev-kpi-label">Resultado do mês (você)</div>
                        <div className="elev-kpi-value" style={{ color: voce < 0 ? "var(--elev-red)" : voce > 0 ? "var(--elev-green)" : undefined }}>
                            {sinal(voce)}
                        </div>
                    </div>
                    <div>
                        <div className="elev-kpi-label">Carteira coletiva</div>
                        <div className="elev-kpi-value">{sinal(carteira)}</div>
                    </div>
                    <div>
                        <div className="elev-kpi-label">Contra o mês anterior</div>
                        <div className="elev-kpi-value">{anterior === null ? "—" : sinal(voce - anterior)}</div>
                    </div>
                </div>

                <div className="elev-fechamento-grid">
                    <div>
                        <h3 className="elev-sub">O que mudou</h3>
                        <ul className="elev-lista">
                            {resumoDoMes(mes).map((f) => (
                                <li key={f}>{f}</li>
                            ))}
                        </ul>
                        {coms.length > 0 && (
                            <>
                                <h3 className="elev-sub">Comunicados do período</h3>
                                {coms.map((c) => (
                                    <article key={c.id} className={`elev-comunicado ${destaque === c.id ? "elev-linha-destaque" : ""}`}>
                                        <div className="elev-comunicado-topo">
                                            <i className="pi pi-megaphone" aria-hidden="true" />
                                            <strong>{c.titulo}</strong>
                                            <span className="elev-muted">{c.data}</span>
                                        </div>
                                        <p>{c.texto}</p>
                                    </article>
                                ))}
                            </>
                        )}
                    </div>
                    <div>
                        <h3 className="elev-sub">Documentos do período</h3>
                        <ul className="elev-docs">
                            <li>
                                <button type="button" className="elev-doc" onClick={() => baixar(`fechamento-${curto}.txt`, relatorio(mes), "text/plain")}>
                                    <i className="pi pi-file" aria-hidden="true" />
                                    <span>
                                        Relatório de fechamento
                                        <small>TXT • {rotulo}</small>
                                    </span>
                                    <i className="pi pi-download" aria-hidden="true" />
                                </button>
                            </li>
                            <li>
                                <button type="button" className="elev-doc" onClick={() => baixar(`lancamentos-${curto}.csv`, csv(mes), "text/csv")}>
                                    <i className="pi pi-table" aria-hidden="true" />
                                    <span>
                                        Lançamentos do mês
                                        <small>CSV • {lancs.length} lançamentos</small>
                                    </span>
                                    <i className="pi pi-download" aria-hidden="true" />
                                </button>
                            </li>
                            {coms.map((c) => (
                                <li key={c.id}>
                                    <button type="button" className="elev-doc" onClick={() => baixar(`comunicado-${c.id}.txt`, `${c.titulo}\n${c.data}\n\n${c.texto}`, "text/plain")}>
                                        <i className="pi pi-megaphone" aria-hidden="true" />
                                        <span>
                                            {c.titulo}
                                            <small>Comunicado • {c.data}</small>
                                        </span>
                                        <i className="pi pi-download" aria-hidden="true" />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>

                <h3 className="elev-sub">Lançamentos que explicam o resultado</h3>
                <DataTable responsiveLayout="stack" breakpoint="760px"
                    value={[...lancs].sort((a, b) => Math.abs(b.valor) - Math.abs(a.valor))}
                    pt={rolavel(`Lançamentos de ${rotulo}`)}
                    dataKey="id"
                    size="small"
                    rowClassName={(l: Lancamento) => (l.id === destaque ? "elev-linha-destaque" : "")}
                >
                    <Column field="data" header="Data" />
                    <Column header="Descrição" body={(l: Lancamento) => <span style={{ color: "var(--elev-text)", fontWeight: 500 }}>{l.descricao}</span>} />
                    <Column header="Categoria" body={(l: Lancamento) => <Tag value={l.categoria} severity={corCategoria[l.categoria]} />} />
                    <Column header="Carteira" align="right" body={(l: Lancamento) => (ehResultado(l) ? sinal(l.valor) : brl(l.valor))} />
                    <Column header="Sua parte" align="right" body={(l: Lancamento) => (ehResultado(l) ? <strong className={l.valor < 0 ? "elev-neg" : "elev-pos"}>{sinal(suaParte(l.valor))}</strong> : "—")} />
                </DataTable>
            </Card>
        </div>
    );
};
