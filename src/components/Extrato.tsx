import { useState } from "react";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Dropdown } from "primereact/dropdown";
import { api, reais } from "../api/cliente";
import { type Aporte, type MeuSaque, NOME_STATUS_SAQUE, type PedidoSaque, type Perfil } from "../api/tipos";
import { useApi } from "../api/useApi";
import { dataBR } from "../data";
import { baixarArquivo, gerarPdf } from "../pdf";
import { KpiCard } from "./KpiCard";
import { rolavel } from "./Tabelas";

/*
 * Extrato da conta, montado dos contratos: aportes, créditos de rendimento (só os já creditados)
 * e o principal restituído no vencimento, mais os pedidos de saque (os recusados não contam).
 * Saldo disponível = rendimentos creditados + capital vencido − saques.
 */

type Tipo = "Aporte" | "Rendimento" | "Vencimento" | "Saque";
export type Movimento = { id: string; data: string; descricao: string; tipo: Tipo; valor: number; saldo: number | null };

const deISO = (iso: string) => {
    const [a, m, d] = iso.split("-").map(Number) as [number, number, number];
    return new Date(a, m - 1, d);
};
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const somaMeses = (d: Date, m: number) => {
    const ultimo = new Date(d.getFullYear(), d.getMonth() + m + 1, 0).getDate();
    return new Date(d.getFullYear(), d.getMonth() + m, Math.min(d.getDate(), ultimo));
};

/** Movimentos até hoje, do mais recente ao mais antigo, com o saldo disponível depois de cada um. */
export const movimentosDaConta = (aportes: Aporte[], hoje = new Date(), saques: PedidoSaque[] = []): Movimento[] => {
    const base: Omit<Movimento, "saldo">[] = [];
    for (const s of saques)
        if (s.status !== "recusado")
            base.push({ id: `s-${s.id}`, data: s.criadoEm.slice(0, 10), descricao: `Saque via Pix — ${NOME_STATUS_SAQUE[s.status].toLowerCase()}`, tipo: "Saque", valor: s.valorCentavos });
    for (const a of aportes) {
        if (deISO(a.dataAporte) <= hoje)
            base.push({ id: `a-${a.id}`, data: a.dataAporte, descricao: `Aporte — contrato de ${a.prazoMeses} meses`, tipo: "Aporte", valor: a.principalCentavos });
        for (let n = 1; n <= a.prazoMeses; n++) {
            const d = somaMeses(deISO(a.dataAporte), n);
            if (d > hoje) break;
            base.push({ id: `r-${a.id}-${n}`, data: iso(d), descricao: `Rendimento — contrato ${dataBR(a.dataAporte)}`, tipo: "Rendimento", valor: a.rendimentoMensalCentavos });
        }
        if (deISO(a.vencimento) <= hoje)
            base.push({ id: `v-${a.id}`, data: a.vencimento, descricao: `Vencimento — principal do contrato ${dataBR(a.dataAporte)}`, tipo: "Vencimento", valor: a.principalRestituidoCentavos });
    }
    base.sort((x, y) => x.data.localeCompare(y.data) || x.id.localeCompare(y.id));
    let saldo = 0;
    const comSaldo = base.map((m) => {
        if (m.tipo === "Rendimento" || m.tipo === "Vencimento") saldo += m.valor;
        if (m.tipo === "Saque") saldo -= m.valor;
        return { ...m, saldo: m.tipo === "Aporte" ? null : saldo };
    });
    return comSaldo.reverse();
};

const ABAS: { rotulo: string; tipos: Tipo[] }[] = [
    { rotulo: "Tudo", tipos: ["Aporte", "Rendimento", "Vencimento", "Saque"] },
    { rotulo: "Aportes", tipos: ["Aporte"] },
    { rotulo: "Rendimentos", tipos: ["Rendimento"] },
    { rotulo: "Saques", tipos: ["Saque"] },
];
const PERIODOS = [
    { label: "Últimos 3 meses", value: 3 },
    { label: "Últimos 6 meses", value: 6 },
    { label: "Últimos 12 meses", value: 12 },
    { label: "Tudo", value: 0 },
];
const PILULA: Record<Tipo, string> = { Aporte: "is-ouro", Rendimento: "is-ativo", Vencimento: "is-azul", Saque: "is-azul" };

/** Gera e baixa o extrato em PDF (todas as movimentações do período escolhido). */
export const baixarExtratoPdf = (movs: Movimento[], nome: string, periodo: string) => {
    const linhas = [
        { texto: "ELEV INVEST — Extrato da conta", tamanho: 16, negrito: true },
        { texto: `${nome} · ${periodo} · emitido em ${new Date().toLocaleDateString("pt-BR")}`, tamanho: 10, espaco: 4 },
        { texto: "Data         Tipo          Valor               Saldo disponível    Descrição", tamanho: 9, negrito: true, espaco: 10 },
        ...movs.map((m) => ({
            texto: `${dataBR(m.data)}   ${m.tipo.padEnd(12)}  ${(m.tipo === "Rendimento" ? "+ " : m.tipo === "Saque" ? "- " : "") + reais(m.valor)}`.padEnd(58) + `${m.saldo === null ? "em contrato" : reais(m.saldo)}`.padEnd(20) + m.descricao,
            tamanho: 9,
        })),
        ...(movs.length ? [] : [{ texto: "Nenhuma movimentação no período.", tamanho: 10 }]),
        { texto: "ELEV Invest - Rendimento pré fixado de 3% ao mês, com contrato por 12 meses. Liquidez imediata dentro das regras do contrato.", tamanho: 8, espaco: 14 },
    ];
    baixarArquivo(`extrato-elev-${new Date().toISOString().slice(0, 10)}.pdf`, gerarPdf(linhas));
};

/** Pedidos de saque do investidor (o admin não tem). */
const useSaques = (perfil: Perfil) => {
    const r = useApi(() => (perfil === "usuario" ? api<MeuSaque>("GET", "/saques").then((d) => d.pedidos) : Promise.resolve([] as PedidoSaque[])), [perfil]);
    return { saques: r.dados ?? [], carregando: r.carregando };
};

export const Extrato = ({ aportes, carregando, perfil }: { aportes: Aporte[]; carregando: boolean; perfil: Perfil }) => {
    const [aba, setAba] = useState(0);
    const [meses, setMeses] = useState(6);
    const s = useSaques(perfil);
    const hoje = new Date();
    const todos = movimentosDaConta(aportes, hoje, s.saques);
    const desde = meses ? iso(somaMeses(hoje, -meses)) : "";
    const visiveis = todos.filter((m) => ABAS[aba]!.tipos.includes(m.tipo) && m.data >= desde);
    const saldo = todos.find((m) => m.saldo !== null)?.saldo ?? 0;
    const emContrato = aportes.filter((a) => deISO(a.vencimento) > hoje && deISO(a.dataAporte) <= hoje).reduce((s, a) => s + a.principalCentavos, 0);
    const saques = todos.filter((m) => m.tipo === "Saque" && m.data >= desde);

    return (
        <>
            <section aria-label="Indicadores" className="elev-row elev-kpis elev-kpis-visao elev-kpis-extrato">
                <KpiCard label="Saldo disponível para saque" value={reais(saldo)} icon="pi pi-wallet" tone="green" contexto="rendimentos já creditados" />
                <KpiCard label="Capital em contrato" value={reais(emContrato)} icon="pi pi-lock" contexto="liberado no vencimento" />
                <KpiCard label="Saques no período" value={reais(saques.reduce((s, m) => s + m.valor, 0))} icon="pi pi-arrow-down" contexto={saques.length ? `${saques.length} pedido(s)` : "nenhum pedido"} />
            </section>
            <section className="elev-card" aria-labelledby="titulo-extrato">
                <div className="elev-card-head">
                    <h2 className="elev-card-title" id="titulo-extrato">
                        Extrato
                    </h2>
                    <span className="elev-muted elev-card-sub">Conta corrente: aportes, rendimentos e saques</span>
                </div>
                <div className="elev-extrato-filtros">
                    <div className="elev-segmentos" role="group" aria-label="Tipo de movimentação">
                        {ABAS.map((a, i) => (
                            <button key={a.rotulo} type="button" className={`elev-aba${aba === i ? " is-ativa" : ""}`} aria-pressed={aba === i} onClick={() => setAba(i)}>
                                {a.rotulo}
                            </button>
                        ))}
                    </div>
                    <div className="elev-extrato-periodo">
                        <label htmlFor="extrato-periodo">Período</label>
                        <Dropdown inputId="extrato-periodo" value={meses} options={PERIODOS} onChange={(e) => setMeses(e.value)} pt={{ select: { "aria-hidden": true }, trigger: { "aria-hidden": true } } as object} />
                    </div>
                </div>
                <DataTable
                    value={visiveis}
                    dataKey="id"
                    size="small"
                    loading={carregando || s.carregando}
                    responsiveLayout="stack"
                    breakpoint="760px"
                    pt={rolavel("Movimentações")}
                    paginator={visiveis.length > 12}
                    rows={12}
                    emptyMessage={aba === 3 ? "Nenhum saque no período." : "Nenhuma movimentação no período."}
                >
                    <Column header="Data" body={(m: Movimento) => dataBR(m.data)} />
                    <Column header="Descrição" body={(m: Movimento) => <strong className="elev-forte">{m.descricao}</strong>} />
                    <Column header="Tipo" body={(m: Movimento) => <span className={`elev-pilula ${PILULA[m.tipo]}`}>{m.tipo}</span>} />
                    <Column
                        header="Valor"
                        body={(m: Movimento) =>
                            m.tipo === "Rendimento" ? <span className="elev-valor-ganho">+ {reais(m.valor)}</span> : m.tipo === "Saque" ? <span className="elev-valor-azul">− {reais(m.valor)}</span> : <span className="elev-forte">{reais(m.valor)}</span>
                        }
                    />
                    <Column header="Saldo" body={(m: Movimento) => (m.saldo === null ? <span className="elev-muted">em contrato</span> : reais(m.saldo))} />
                </DataTable>
            </section>
        </>
    );
};

export const BotaoBaixarExtrato = ({ aportes, nome, perfil }: { aportes: Aporte[]; nome: string; perfil: Perfil }) => {
    const { saques } = useSaques(perfil);
    return (
        <Button
            label="Baixar extrato (PDF)"
            icon="pi pi-download"
            outlined
            className="elev-btn-ghost elev-btn-ouro"
            onClick={() => baixarExtratoPdf(movimentosDaConta(aportes, new Date(), saques), nome, "todas as movimentações")}
        />
    );
};
