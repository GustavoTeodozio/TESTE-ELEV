import { useEffect, useState } from "react";
import { Button } from "primereact/button";
import { Dialog } from "primereact/dialog";
import { Message } from "primereact/message";
import { api, dataBr, ErroApi } from "../api/cliente";
import { type ConferenciaDocumentos, type ContaSemDocumento, NOME_MOTIVO_DOCUMENTO } from "../api/tipos";

type ResultadoPedido = { id: string; pedidoEm: string; email: "enviado" | "desligado" | "falhou" };
type EnvioPedidos = { iniciadoEm: string; terminadoEm: string | null; total: number; enviados: number; falhas: { nome: string; email: string }[] };
type Automatico = ConferenciaDocumentos & { pedidosNovos: number; jaPedidos: number; envio: EnvioPedidos | null };

/**
 * Admin, em Cadastros › Contas: confere de uma vez se o arquivo do documento com foto de cada conta
 * ainda abre, e pede para quem está sem ele anexar de novo (e-mail + aviso no sino + faixa no topo).
 */
export const ConferirDocumentos = () => {
    const [conferindo, setConferindo] = useState(false);
    const [resultado, setResultado] = useState<ConferenciaDocumentos | null>(null);
    const [pedindo, setPedindo] = useState<string | "todos" | null>(null);
    const [aviso, setAviso] = useState<{ sev: "success" | "warn" | "error"; texto: string } | null>(null);
    const [confirmando, setConfirmando] = useState(false);
    const [automatico, setAutomatico] = useState(false);
    const [envio, setEnvio] = useState<EnvioPedidos | null>(null);

    // e-mails do pedido automático saem em segundo plano no servidor: acompanha até terminar
    useEffect(() => {
        void api<{ envio: EnvioPedidos | null }>("GET", "/admin/documentos/pedir-automatico")
            .then((r) => setEnvio(r.envio))
            .catch(() => {});
    }, []);
    useEffect(() => {
        if (!envio || envio.terminadoEm) return;
        const t = setInterval(() => {
            void api<{ envio: EnvioPedidos | null }>("GET", "/admin/documentos/pedir-automatico")
                .then((r) => setEnvio(r.envio))
                .catch(() => {});
        }, 3000);
        return () => clearInterval(t);
    }, [envio]);

    const conferirEPedir = async () => {
        setConfirmando(false);
        setAutomatico(true);
        setAviso(null);
        try {
            const r = await api<Automatico>("POST", "/admin/documentos/pedir-automatico");
            setResultado(r);
            setEnvio(r.envio);
            const partes =
                r.faltando.length === 0
                    ? [`${r.conferidas} contas conferidas: todos os documentos abrem. Nenhum pedido enviado.`]
                    : [
                          r.pedidosNovos ? `${r.pedidosNovos === 1 ? "1 pessoa recebeu" : `${r.pedidosNovos} pessoas receberam`} o pedido no sistema${r.envio ? " e por e-mail" : ""}.` : "Nenhum pedido novo.",
                          r.jaPedidos ? `${r.jaPedidos === 1 ? "1 já tinha" : `${r.jaPedidos} já tinham`} recebido antes e não ${r.jaPedidos === 1 ? "recebeu" : "receberam"} de novo.` : "",
                          r.pedidosNovos && !r.emailLigado ? "O e-mail está desligado no servidor: elas veem o aviso quando entrarem." : "",
                      ];
            setAviso({ sev: r.pedidosNovos && !r.emailLigado ? "warn" : "success", texto: partes.filter(Boolean).join(" ") });
        } catch (e) {
            setAviso({ sev: "error", texto: e instanceof ErroApi ? e.message : "Não foi possível conferir." });
        } finally {
            setAutomatico(false);
        }
    };

    const conferir = async () => {
        setConferindo(true);
        setAviso(null);
        try {
            setResultado(await api<ConferenciaDocumentos>("POST", "/admin/documentos/conferir"));
        } catch (e) {
            setAviso({ sev: "error", texto: e instanceof ErroApi ? e.message : "Não foi possível conferir." });
        } finally {
            setConferindo(false);
        }
    };

    const marcar = (r: ResultadoPedido) =>
        setResultado((atual) => (atual ? { ...atual, faltando: atual.faltando.map((c) => (c.id === r.id ? { ...c, pedidoEm: r.pedidoEm } : c)) } : atual));

    const pedir = async (contas: ContaSemDocumento[], quem: string | "todos") => {
        setPedindo(quem);
        setAviso(null);
        let ok = 0;
        let semEmail = 0;
        const falhas: string[] = [];
        for (const c of contas) {
            try {
                const r = await api<ResultadoPedido>("POST", `/admin/contas/${c.id}/pedir-documento`);
                marcar(r);
                ok++;
                if (r.email !== "enviado") semEmail++;
            } catch {
                falhas.push(c.nome);
            }
        }
        setPedindo(null);
        const partes = [`${ok === 1 ? "Pedido enviado" : `${ok} pedidos enviados`}.`];
        if (semEmail) partes.push(`${semEmail === 1 ? "Um não foi" : `${semEmail} não foram`} por e-mail (a pessoa vê o aviso no sistema quando entrar).`);
        if (falhas.length) partes.push(`Não foi possível pedir para: ${falhas.join(", ")}.`);
        setAviso({ sev: falhas.length || semEmail ? "warn" : "success", texto: partes.join(" ") });
    };

    const faltando = resultado?.faltando ?? [];
    const semPedido = faltando.filter((c) => !c.pedidoEm);

    return (
        <section className="elev-conferir-doc" aria-labelledby="titulo-conferir-doc">
            <div className="elev-conferir-doc-topo">
                <div>
                    <h3 id="titulo-conferir-doc" className="elev-conferir-doc-titulo">
                        Documentos com foto
                    </h3>
                    <p className="elev-muted elev-letra-miuda">Confere se o arquivo de cada conta ainda abre. Para quem estiver sem, peça para anexar de novo.</p>
                </div>
                <div className="elev-conferir-doc-botoes">
                    <Button label="Só conferir" icon="pi pi-search" outlined className="elev-btn-ghost" loading={conferindo} disabled={automatico} onClick={() => void conferir()} />
                    <Button
                        label="Conferir e pedir automaticamente"
                        icon="pi pi-bolt"
                        className="elev-btn-neon"
                        loading={automatico}
                        disabled={conferindo || (!!envio && !envio.terminadoEm)}
                        onClick={() => setConfirmando(true)}
                    />
                </div>
            </div>
            {envio && !envio.terminadoEm && (
                <p className="elev-envio-andamento" role="status">
                    <i className="pi pi-spin pi-spinner" aria-hidden="true" /> Enviando e-mails do pedido: {envio.enviados + envio.falhas.length} de {envio.total}. Pode sair desta tela: o envio continua no servidor.
                </p>
            )}
            {envio?.terminadoEm && envio.falhas.length > 0 && (
                <Message severity="warn" className="elev-msg-bloco" text={`E-mail não enviado para: ${envio.falhas.map((f) => f.nome).join(", ")}. Elas veem o aviso quando entrarem no sistema.`} />
            )}
            {aviso && <Message severity={aviso.sev} text={aviso.texto} className="elev-msg-bloco" role="status" />}
            {resultado && (
                <div role="status" className="elev-conferir-doc-resultado">
                    {faltando.length === 0 ? (
                        <p className="elev-conferir-doc-ok">
                            <i className="pi pi-check-circle" aria-hidden="true" /> {resultado.conferidas} contas conferidas: todos os documentos abrem.
                        </p>
                    ) : (
                        <>
                            <div className="elev-conferir-doc-resumo">
                                <p>
                                    <strong>{faltando.length}</strong> de {resultado.conferidas} contas estão sem o documento.
                                    {!resultado.emailLigado && " O e-mail está desligado no servidor: a pessoa vê o aviso quando entrar no sistema."}
                                </p>
                                <Button
                                    label={`Pedir a todos (${semPedido.length})`}
                                    icon="pi pi-send"
                                    className="elev-btn-neon"
                                    size="small"
                                    disabled={semPedido.length === 0 || pedindo !== null}
                                    loading={pedindo === "todos"}
                                    onClick={() => void pedir(semPedido, "todos")}
                                />
                            </div>
                            <ul className="elev-conferir-doc-lista" aria-label="Contas sem o documento">
                                {faltando.map((c) => (
                                    <li key={c.id} className="elev-conferir-doc-item">
                                        <span className="elev-nome-cpf">
                                            <span className="elev-forte">{c.nome}</span>
                                            <span className="elev-muted">
                                                {c.email} · {NOME_MOTIVO_DOCUMENTO[c.motivo]}
                                            </span>
                                        </span>
                                        {c.pedidoEm ? (
                                            <span className="elev-saque-status">
                                                <span className="elev-pilula is-ouro">Pedido</span>
                                                <span className="elev-muted">em {dataBr(c.pedidoEm)}</span>
                                                <Button
                                                    label="Pedir de novo"
                                                    size="small"
                                                    text
                                                    aria-label={`Pedir de novo o documento de ${c.nome}`}
                                                    disabled={pedindo !== null}
                                                    loading={pedindo === c.id}
                                                    onClick={() => void pedir([c], c.id)}
                                                />
                                            </span>
                                        ) : (
                                            <Button
                                                label="Pedir documento"
                                                icon="pi pi-send"
                                                size="small"
                                                outlined
                                                className="elev-btn-ouro"
                                                aria-label={`Pedir o documento de ${c.nome}`}
                                                disabled={pedindo !== null}
                                                loading={pedindo === c.id}
                                                onClick={() => void pedir([c], c.id)}
                                            />
                                        )}
                                    </li>
                                ))}
                            </ul>
                        </>
                    )}
                </div>
            )}
            <Dialog visible={confirmando} onHide={() => setConfirmando(false)} header="Conferir e pedir automaticamente" className="elev-dialog" style={{ width: "min(480px, 94vw)" }}>
                <p style={{ marginTop: 0 }}>O sistema confere o documento de todas as contas e, para quem estiver sem, pede para anexar de novo:</p>
                <ul className="elev-lista-simples">
                    <li>aviso no sino e faixa no topo do sistema, na hora;</li>
                    <li>e-mail “Envie de novo seu documento com foto”, um a cada 3 segundos.</li>
                </ul>
                <p className="elev-muted">Quem já recebeu o pedido não recebe de novo.</p>
                <div className="elev-botoes">
                    <Button type="button" label="Voltar" text onClick={() => setConfirmando(false)} />
                    <Button type="button" label="Conferir e pedir" icon="pi pi-send" className="elev-btn-neon" onClick={() => void conferirEPedir()} />
                </div>
            </Dialog>
        </section>
    );
};
