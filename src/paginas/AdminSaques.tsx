import { type FormEvent, useState } from "react";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Dialog } from "primereact/dialog";
import { InputTextarea } from "primereact/inputtextarea";
import { Message } from "primereact/message";
import { api, dataBr, ErroApi, reais } from "../api/cliente";
import { CLASSE_STATUS_SAQUE, destinoPix, type FilaSaques, NOME_STATUS_SAQUE, NOME_TIPO_SAQUE, type SaqueNaFila, type StatusSaque } from "../api/tipos";
import { useApi } from "../api/useApi";
import { KpiCard } from "../components/KpiCard";
import { rolavel } from "../components/Tabelas";
import { baixarArquivo } from "../pdf";

const ABAS: { status: StatusSaque; rotulo: string }[] = [
    { status: "pendente", rotulo: "Pendentes" },
    { status: "aprovado", rotulo: "Aprovados" },
    { status: "pago", rotulo: "Pagos" },
    { status: "recusado", rotulo: "Recusados" },
];

const CLASSE_TIPO: Record<SaqueNaFila["tipo"], string> = { rendimento: "is-ativo", vencimento: "is-ouro", comissao: "is-azul" };
const ORIGEM: Record<SaqueNaFila["tipo"], string> = { rendimento: "Rendimentos creditados", vencimento: "Capital de contrato vencido", comissao: "Comissões" };

const csv = (linhas: (string | number)[][]) => linhas.map((l) => l.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(";")).join("\r\n");

/** Botão do cabeçalho: baixa todos os pedidos (de todos os status) em CSV, com a chave Pix para pagar. */
export const BotaoExportarFila = () => {
    const [gerando, setGerando] = useState(false);
    const exportar = async () => {
        setGerando(true);
        try {
            const { itens } = await api<FilaSaques>("GET", "/admin/saques?status=todos");
            const linhas = itens.map((s) => [
                s.usuarioNome,
                NOME_TIPO_SAQUE[s.tipo],
                (s.valorCentavos / 100).toFixed(2).replace(".", ","),
                destinoPix(s.chavePixTipo),
                s.chavePix,
                dataBr(s.criadoEm),
                NOME_STATUS_SAQUE[s.status],
            ]);
            const conteudo = csv([["Investidor", "Tipo", "Valor (R$)", "Destino", "Chave Pix", "Pedido em", "Status"], ...linhas]);
            baixarArquivo(`fila-de-saques-${new Date().toISOString().slice(0, 10)}.csv`, new Blob(["﻿" + conteudo], { type: "text/csv;charset=utf-8" }));
        } finally {
            setGerando(false);
        }
    };
    return <Button label="Exportar fila" icon="pi pi-download" outlined className="elev-btn-ouro elev-btn-acao" loading={gerando} onClick={() => void exportar()} />;
};

/** Admin — Saques: fila de pedidos (pendentes, aprovados, pagos, recusados) e os números do mês. */
export const AdminSaques = () => {
    const [aba, setAba] = useState<StatusSaque>("pendente");
    const fila = useApi(() => api<FilaSaques>("GET", `/admin/saques?status=${aba}`), [aba]);
    const [recusando, setRecusando] = useState<SaqueNaFila | null>(null);
    const [ocupado, setOcupado] = useState<string | null>(null);
    const [aviso, setAviso] = useState<{ sev: "success" | "error"; texto: string } | null>(null);
    const r = fila.dados?.resumo;

    const agir = async (s: SaqueNaFila, acao: "aprovar" | "pagar") => {
        setOcupado(s.id);
        setAviso(null);
        try {
            await api("POST", `/admin/saques/${s.id}/${acao}`);
            setAviso({ sev: "success", texto: acao === "pagar" ? `Saque de ${s.usuarioNome} (${reais(s.valorCentavos)}) marcado como pago.` : `Saque de ${s.usuarioNome} aprovado.` });
            await fila.recarregar();
        } catch (e) {
            setAviso({ sev: "error", texto: e instanceof ErroApi ? e.message : "Não foi possível concluir." });
        } finally {
            setOcupado(null);
        }
    };

    return (
        <>
            <section aria-label="Indicadores de saques" className="elev-row elev-kpis elev-kpis-visao elev-kpis-saques">
                <KpiCard label="Pedidos pendentes" value={r ? String(r.pendentes) : "…"} icon="pi pi-inbox" contexto={r ? `${reais(r.pendentesCentavos)} no total` : undefined} />
                <KpiCard label="Pagos este mês" value={r ? String(r.pagosMes) : "…"} icon="pi pi-check-circle" contexto={r ? reais(r.pagosMesCentavos) : undefined} />
                <KpiCard
                    label="Vencimentos nos próximos 30 dias"
                    value={r ? String(r.vencimentos30Dias) : "…"}
                    icon="pi pi-calendar"
                    contexto={r ? `${reais(r.vencimentos30DiasCentavos)} de capital a devolver` : undefined}
                />
                <KpiCard label="Comissões a pagar" value={r ? reais(r.comissoesMesCentavos) : "…"} icon="pi pi-percentage" contexto="fechamento do mês" />
            </section>

            <section className="elev-card" aria-labelledby="titulo-fila-saques">
                <div className="elev-card-head">
                    <h2 className="elev-card-title" id="titulo-fila-saques">
                        Fila de saques
                    </h2>
                </div>
                <div className="elev-extrato-filtros">
                    <div className="elev-segmentos" role="group" aria-label="Status dos pedidos">
                        {ABAS.map((a) => (
                            <button key={a.status} type="button" className={`elev-aba${aba === a.status ? " is-ativa" : ""}`} aria-pressed={aba === a.status} onClick={() => setAba(a.status)}>
                                {a.rotulo}
                                {a.status === "pendente" && r ? ` (${r.pendentes})` : ""}
                            </button>
                        ))}
                    </div>
                    <span className="elev-muted">Quem paga: operador financeiro</span>
                </div>
                {fila.erro && <Message severity="error" text={fila.erro} />}
                {aviso && <Message severity={aviso.sev} text={aviso.texto} className="elev-msg-bloco" role="status" />}
                <DataTable
                    value={fila.dados?.itens ?? []}
                    loading={fila.carregando}
                    dataKey="id"
                    size="small"
                    className="elev-table"
                    responsiveLayout="stack"
                    breakpoint="760px"
                    emptyMessage={aba === "pendente" ? "Nenhum pedido aguardando." : "Nenhum pedido aqui."}
                    pt={rolavel("Pedidos de saque")}
                >
                    <Column
                        header="Investidor"
                        body={(s: SaqueNaFila) => (
                            <span className="elev-nome-cpf">
                                <span className="elev-forte">{s.usuarioNome}</span>
                                <span className="elev-muted">{ORIGEM[s.tipo]}</span>
                            </span>
                        )}
                    />
                    <Column header="Tipo" body={(s: SaqueNaFila) => <span className={`elev-pilula ${CLASSE_TIPO[s.tipo]}`}>{NOME_TIPO_SAQUE[s.tipo]}</span>} />
                    <Column header="Valor" body={(s: SaqueNaFila) => <strong className="elev-forte">{reais(s.valorCentavos)}</strong>} />
                    <Column
                        header="Destino"
                        body={(s: SaqueNaFila) => (
                            <span className="elev-nome-cpf">
                                <span>{destinoPix(s.chavePixTipo)}</span>
                                <span className="elev-muted">{s.chavePix}</span>
                            </span>
                        )}
                    />
                    <Column header="Pedido em" body={(s: SaqueNaFila) => dataBr(s.criadoEm)} />
                    <Column
                        header={<span className="p-hidden-accessible">Ações</span>}
                        body={(s: SaqueNaFila) =>
                            s.status === "pendente" || s.status === "aprovado" ? (
                                <div className="elev-acoes-saque">
                                    <Button label="Recusar" size="small" outlined severity="danger" aria-label={`Recusar saque de ${s.usuarioNome}, ${reais(s.valorCentavos)}`} onClick={() => setRecusando(s)} />
                                    <Button
                                        label={s.status === "pendente" ? "Aprovar e pagar" : "Marcar como pago"}
                                        size="small"
                                        className="elev-btn-neon"
                                        loading={ocupado === s.id}
                                        aria-label={`${s.status === "pendente" ? "Aprovar e pagar" : "Marcar como pago"}: saque de ${s.usuarioNome}, ${reais(s.valorCentavos)}`}
                                        onClick={() => void agir(s, "pagar")}
                                    />
                                </div>
                            ) : (
                                <span className="elev-saque-status">
                                    <span className={`elev-pilula ${CLASSE_STATUS_SAQUE[s.status]}`}>{NOME_STATUS_SAQUE[s.status]}</span>
                                    <span className="elev-muted">{s.status === "pago" && s.pagoEm ? `em ${dataBr(s.pagoEm)}` : s.motivoRecusa}</span>
                                </span>
                            )
                        }
                    />
                </DataTable>
                <p className="elev-muted elev-letra-miuda">Ambiente de simulação: “pagar” só registra o pagamento, nenhum Pix é enviado.</p>
            </section>

            {recusando && (
                <RecusarSaque
                    saque={recusando}
                    onFechar={() => setRecusando(null)}
                    onRecusado={() => {
                        setAviso({ sev: "success", texto: `Saque de ${recusando.usuarioNome} recusado. O valor voltou ao disponível dele.` });
                        setRecusando(null);
                        void fila.recarregar();
                    }}
                />
            )}
        </>
    );
};

const RecusarSaque = ({ saque, onFechar, onRecusado }: { saque: SaqueNaFila; onFechar: () => void; onRecusado: () => void }) => {
    const [motivo, setMotivo] = useState("");
    const [erro, setErro] = useState<string | null>(null);
    const [enviando, setEnviando] = useState(false);
    const enviar = async (e: FormEvent) => {
        e.preventDefault();
        setEnviando(true);
        setErro(null);
        try {
            await api("POST", `/admin/saques/${saque.id}/recusar`, { motivo });
            onRecusado();
        } catch (err) {
            setErro(err instanceof ErroApi ? (Object.values(err.campos)[0] ?? err.message) : "Não foi possível recusar.");
        } finally {
            setEnviando(false);
        }
    };
    return (
        <Dialog visible onHide={onFechar} header={`Recusar saque de ${saque.usuarioNome}`} className="elev-dialog" style={{ width: "min(480px, 94vw)" }}>
            <form onSubmit={enviar} noValidate>
                <p className="elev-muted" style={{ marginTop: 0 }}>
                    {reais(saque.valorCentavos)} · {destinoPix(saque.chavePixTipo)}. O valor volta ao disponível do investidor, que vê o motivo em Meus pedidos.
                </p>
                <div className="elev-field">
                    <label htmlFor="saque-motivo">Motivo da recusa</label>
                    <InputTextarea
                        id="saque-motivo"
                        value={motivo}
                        onChange={(e) => setMotivo(e.target.value)}
                        rows={3}
                        autoResize
                        invalid={!!erro}
                        aria-invalid={!!erro || undefined}
                        aria-describedby={erro ? "saque-motivo-erro" : undefined}
                    />
                    {erro && (
                        <small id="saque-motivo-erro" className="elev-erro-campo">
                            {erro}
                        </small>
                    )}
                </div>
                <div className="elev-botoes">
                    <Button type="button" label="Voltar" text onClick={onFechar} />
                    <Button type="submit" label="Confirmar recusa" severity="danger" loading={enviando} />
                </div>
            </form>
        </Dialog>
    );
};
