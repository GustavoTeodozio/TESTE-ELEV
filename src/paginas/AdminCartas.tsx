import { type FormEvent, useRef, useState } from "react";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Dialog } from "primereact/dialog";
import { InputTextarea } from "primereact/inputtextarea";
import { Message } from "primereact/message";
import { api, baixarDaApi, dataBr, ErroApi, reais } from "../api/cliente";
import { CLASSE_STATUS_CARTA, type CartaNaFila, type FilaCartas, NOME_STATUS_CARTA, type StatusCarta } from "../api/tipos";
import { useApi } from "../api/useApi";
import { rolavel } from "../components/Tabelas";

type Filtro = StatusCarta | "todas";
const ABAS: { status: Filtro; rotulo: string }[] = [
    { status: "pendente", rotulo: "Pendentes" },
    { status: "disponivel", rotulo: "Liberadas" },
    { status: "recusada", rotulo: "Recusadas" },
    { status: "todas", rotulo: "Todas" },
];

/** Admin — Carta fiança: pedidos dos investidores. Anexar o PDF da seguradora libera o download; ou recusar com motivo. */
export const AdminCartas = () => {
    const [aba, setAba] = useState<Filtro>("pendente");
    const fila = useApi(() => api<FilaCartas>("GET", `/admin/cartas-fianca?status=${aba}`), [aba]);
    const [recusando, setRecusando] = useState<CartaNaFila | null>(null);
    const [aviso, setAviso] = useState<{ sev: "success" | "error"; texto: string } | null>(null);
    const pendentes = fila.dados?.pendentes;

    return (
        <>
            <section className="elev-card" aria-labelledby="titulo-fila-cartas">
                <div className="elev-card-head">
                    <h2 className="elev-card-title" id="titulo-fila-cartas">
                        Solicitações de carta fiança
                    </h2>
                </div>
                <div className="elev-extrato-filtros">
                    <div className="elev-segmentos" role="group" aria-label="Status das solicitações">
                        {ABAS.map((a) => (
                            <button key={a.status} type="button" className={`elev-aba${aba === a.status ? " is-ativa" : ""}`} aria-pressed={aba === a.status} onClick={() => setAba(a.status)}>
                                {a.rotulo}
                                {a.status === "pendente" && pendentes !== undefined ? ` (${pendentes})` : ""}
                            </button>
                        ))}
                    </div>
                    <span className="elev-muted">Prazo prometido: até {fila.dados?.prazoDias ?? 7} dias</span>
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
                    emptyMessage={aba === "pendente" ? "Nenhuma solicitação aguardando." : "Nenhuma solicitação aqui."}
                    pt={rolavel("Solicitações de carta fiança")}
                >
                    <Column
                        header="Investidor"
                        body={(c: CartaNaFila) => (
                            <span className="elev-nome-cpf">
                                <span className="elev-forte">{c.usuarioNome}</span>
                                <span className="elev-muted">{c.usuarioEmail}</span>
                            </span>
                        )}
                    />
                    <Column
                        header="Aporte"
                        body={(c: CartaNaFila) => (
                            <span className="elev-nome-cpf">
                                <strong className="elev-forte">{reais(c.valorCentavos)}</strong>
                                <span className="elev-muted">em {dataBr(c.dataAporte)}</span>
                            </span>
                        )}
                    />
                    <Column header="Pedido em" body={(c: CartaNaFila) => dataBr(c.solicitadaEm)} />
                    <Column
                        header="Status"
                        body={(c: CartaNaFila) => (
                            <span className="elev-saque-status">
                                <span className={`elev-pilula ${CLASSE_STATUS_CARTA[c.status]}`}>{NOME_STATUS_CARTA[c.status]}</span>
                                <span className="elev-muted">{c.status === "disponivel" && c.liberadaEm ? `em ${dataBr(c.liberadaEm)}` : c.status === "recusada" ? c.motivoRecusa : null}</span>
                            </span>
                        )}
                    />
                    <Column
                        header={<span className="p-hidden-accessible">Ações</span>}
                        body={(c: CartaNaFila) =>
                            c.status === "recusada" ? null : (
                                <AcoesCarta
                                    c={c}
                                    onRecusar={() => setRecusando(c)}
                                    onAviso={setAviso}
                                    onMudou={async (texto) => {
                                        setAviso({ sev: "success", texto });
                                        await fila.recarregar();
                                    }}
                                />
                            )
                        }
                    />
                </DataTable>
                <p className="elev-muted elev-letra-miuda">Anexe o PDF emitido pela seguradora: a carta fica disponível na hora para o investidor baixar, e ele é avisado no sino.</p>
            </section>

            {recusando && (
                <RecusarCarta
                    carta={recusando}
                    onFechar={() => setRecusando(null)}
                    onRecusado={() => {
                        setAviso({ sev: "success", texto: `Solicitação de ${recusando.usuarioNome} recusada. Ele vê o motivo e pode pedir de novo.` });
                        setRecusando(null);
                        void fila.recarregar();
                    }}
                />
            )}
        </>
    );
};

/** Anexar (ou trocar) o PDF, baixar o que já foi anexado e recusar um pedido pendente. */
const AcoesCarta = ({
    c,
    onRecusar,
    onAviso,
    onMudou,
}: {
    c: CartaNaFila;
    onRecusar: () => void;
    onAviso: (a: { sev: "success" | "error"; texto: string }) => void;
    onMudou: (texto: string) => Promise<void>;
}) => {
    const arquivo = useRef<HTMLInputElement>(null);
    const [enviando, setEnviando] = useState(false);
    const rotulo = `${c.usuarioNome}, aporte de ${reais(c.valorCentavos)}`;
    const anexar = async (f: File | undefined) => {
        if (!f) return;
        setEnviando(true);
        try {
            const form = new FormData();
            form.append("documento", f);
            await api("POST", `/admin/cartas-fianca/${c.id}/anexar`, form);
            await onMudou(c.status === "pendente" ? `Carta fiança de ${c.usuarioNome} liberada para download.` : `PDF da carta fiança de ${c.usuarioNome} trocado.`);
        } catch (e) {
            onAviso({ sev: "error", texto: e instanceof ErroApi ? (Object.values(e.campos)[0] ?? e.message) : "Não foi possível anexar." });
        } finally {
            setEnviando(false);
            if (arquivo.current) arquivo.current.value = "";
        }
    };
    return (
        <div className="elev-acoes-saque">
            <input
                ref={arquivo}
                type="file"
                accept="application/pdf"
                className="p-hidden-accessible"
                tabIndex={-1}
                aria-hidden="true"
                onChange={(e) => void anexar(e.target.files?.[0])}
                data-testid={`anexar-carta-${c.id}`}
            />
            {c.status === "pendente" && <Button label="Recusar" size="small" outlined severity="danger" aria-label={`Recusar carta fiança de ${rotulo}`} onClick={onRecusar} />}
            {c.status === "disponivel" && (
                <Button
                    label="Baixar"
                    icon="pi pi-download"
                    size="small"
                    text
                    aria-label={`Baixar carta fiança de ${rotulo}`}
                    onClick={() => baixarDaApi(`/cartas-fianca/${c.id}/pdf`, "carta-fianca-elev.pdf").catch((e: unknown) => onAviso({ sev: "error", texto: e instanceof ErroApi ? e.message : "Não foi possível baixar." }))}
                />
            )}
            <Button
                label={c.status === "pendente" ? "Anexar PDF e liberar" : "Trocar PDF"}
                icon="pi pi-upload"
                size="small"
                className={c.status === "pendente" ? "elev-btn-neon" : "elev-btn-acao"}
                outlined={c.status !== "pendente"}
                loading={enviando}
                aria-label={`${c.status === "pendente" ? "Anexar PDF e liberar" : "Trocar PDF"}: carta fiança de ${rotulo}`}
                onClick={() => arquivo.current?.click()}
            />
        </div>
    );
};

const RecusarCarta = ({ carta, onFechar, onRecusado }: { carta: CartaNaFila; onFechar: () => void; onRecusado: () => void }) => {
    const [motivo, setMotivo] = useState("");
    const [erro, setErro] = useState<string | null>(null);
    const [enviando, setEnviando] = useState(false);
    const enviar = async (e: FormEvent) => {
        e.preventDefault();
        setEnviando(true);
        setErro(null);
        try {
            await api("POST", `/admin/cartas-fianca/${carta.id}/recusar`, { motivo });
            onRecusado();
        } catch (err) {
            setErro(err instanceof ErroApi ? (Object.values(err.campos)[0] ?? err.message) : "Não foi possível recusar.");
        } finally {
            setEnviando(false);
        }
    };
    return (
        <Dialog visible onHide={onFechar} header={`Recusar carta fiança de ${carta.usuarioNome}`} className="elev-dialog" style={{ width: "min(480px, 94vw)" }}>
            <form onSubmit={enviar} noValidate>
                <p className="elev-muted" style={{ marginTop: 0 }}>
                    Aporte de {reais(carta.valorCentavos)} em {dataBr(carta.dataAporte)}. O investidor vê o motivo e pode pedir de novo.
                </p>
                <div className="elev-field">
                    <label htmlFor="carta-motivo">Motivo da recusa</label>
                    <InputTextarea
                        id="carta-motivo"
                        value={motivo}
                        onChange={(e) => setMotivo(e.target.value)}
                        rows={3}
                        autoResize
                        invalid={!!erro}
                        aria-invalid={!!erro || undefined}
                        aria-describedby={erro ? "carta-motivo-erro" : undefined}
                    />
                    {erro && (
                        <small id="carta-motivo-erro" className="elev-erro-campo">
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
