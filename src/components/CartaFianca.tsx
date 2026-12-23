import { useState } from "react";
import { Button } from "primereact/button";
import { Message } from "primereact/message";
import { api, baixarDaApi, dataBr, ErroApi, reais } from "../api/cliente";
import { CLASSE_STATUS_CARTA, type MinhasCartas, NOME_STATUS_CARTA } from "../api/tipos";
import { useApi } from "../api/useApi";

/** Investidor — Carta fiança: uma por aporte confirmado. Pede aqui e, quando o admin liberar, baixa o PDF. */
export const CartaFianca = () => {
    const lista = useApi(() => api<MinhasCartas>("GET", "/cartas-fianca"));
    const [ocupado, setOcupado] = useState<string | null>(null);
    const [aviso, setAviso] = useState<{ sev: "success" | "error"; texto: string } | null>(null);
    const prazo = lista.dados?.prazoDias ?? 7;
    const itens = lista.dados?.itens ?? [];

    const pedir = async (aporteId: string) => {
        setOcupado(aporteId);
        setAviso(null);
        try {
            await api("POST", "/cartas-fianca", { aporteId });
            setAviso({ sev: "success", texto: `Carta fiança solicitada. Ela fica disponível aqui em até ${prazo} dias, assim que a seguradora emitir.` });
            await lista.recarregar();
        } catch (e) {
            setAviso({ sev: "error", texto: e instanceof ErroApi ? e.message : "Não foi possível solicitar." });
        } finally {
            setOcupado(null);
        }
    };
    const baixar = (cartaId: string) => {
        setAviso(null);
        baixarDaApi(`/cartas-fianca/${cartaId}/pdf`, "carta-fianca-elev.pdf").catch((e: unknown) => setAviso({ sev: "error", texto: e instanceof ErroApi ? e.message : "Não foi possível baixar." }));
    };

    return (
        <section className="elev-card" aria-labelledby="titulo-cartas">
            <div className="elev-card-head">
                <h2 className="elev-card-title" id="titulo-cartas">
                    Cartas fiança dos seus aportes
                </h2>
            </div>
            <p className="elev-muted elev-carta-aviso">
                <i className="pi pi-info-circle" aria-hidden="true" /> A carta-fiança será disponibilizada em até {prazo} dias para download nesta área assim que emitida pela seguradora.
            </p>
            {lista.erro && <Message severity="error" text={lista.erro} />}
            {aviso && <Message severity={aviso.sev} text={aviso.texto} className="elev-msg-bloco" role="status" />}
            {!lista.carregando && !lista.erro && itens.length === 0 && (
                <p className="elev-vazio">Você ainda não tem aporte com pagamento confirmado. Faça um aporte para solicitar a carta fiança.</p>
            )}
            {itens.length > 0 && (
                <ul className="elev-cartas" aria-label="Aportes">
                    {itens.map((i) => {
                        const c = i.carta;
                        const rotulo = `aporte de ${dataBr(i.dataAporte)}, ${reais(i.valorCentavos)}`;
                        return (
                            <li key={i.aporteId} className="elev-carta">
                                <div className="elev-carta-info">
                                    <strong className="elev-forte">{reais(i.valorCentavos)}</strong>
                                    <span className="elev-muted">
                                        Aporte de {dataBr(i.dataAporte)} · vence em {dataBr(i.vencimento)}
                                    </span>
                                </div>
                                <div className="elev-carta-estado">
                                    {c && (
                                        <span className="elev-saque-status">
                                            <span className={`elev-pilula ${CLASSE_STATUS_CARTA[c.status]}`}>{NOME_STATUS_CARTA[c.status]}</span>
                                            <span className="elev-muted">
                                                {c.status === "pendente"
                                                    ? `em ${dataBr(c.solicitadaEm)} · aguardando a seguradora`
                                                    : c.status === "disponivel"
                                                      ? `em ${dataBr(c.liberadaEm ?? c.solicitadaEm)}`
                                                      : c.motivoRecusa}
                                            </span>
                                        </span>
                                    )}
                                    {c?.status === "disponivel" ? (
                                        <Button label="Baixar PDF" icon="pi pi-download" size="small" className="elev-btn-neon" aria-label={`Baixar carta fiança do ${rotulo}`} onClick={() => baixar(c.id)} />
                                    ) : c?.status === "pendente" ? null : (
                                        <Button
                                            label={c?.status === "recusada" ? "Solicitar de novo" : "Solicitar carta fiança"}
                                            icon="pi pi-send"
                                            size="small"
                                            outlined
                                            className="elev-btn-ouro"
                                            loading={ocupado === i.aporteId}
                                            aria-label={`${c?.status === "recusada" ? "Solicitar de novo" : "Solicitar"} a carta fiança do ${rotulo}`}
                                            onClick={() => void pedir(i.aporteId)}
                                        />
                                    )}
                                </div>
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
};
