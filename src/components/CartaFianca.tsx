import { type FormEvent, useState } from "react";
import { Button } from "primereact/button";
import { Dialog } from "primereact/dialog";
import { Message } from "primereact/message";
import { api, baixarDaApi, dataBr, ErroApi, reais } from "../api/cliente";
import { CLASSE_STATUS_CARTA, type MinhasCartas, NOME_STATUS_CARTA } from "../api/tipos";
import { useApi } from "../api/useApi";

/** Investidor — Carta fiança: uma por aporte confirmado. Pede aqui e, quando o admin liberar, baixa o PDF. */
export const CartaFianca = () => {
    const lista = useApi(() => api<MinhasCartas>("GET", "/cartas-fianca"));
    const [ocupado, setOcupado] = useState<string | null>(null);
    const [aviso, setAviso] = useState<{ sev: "success" | "error"; texto: string } | null>(null);
    const [escolhendo, setEscolhendo] = useState(false);
    const prazo = lista.dados?.prazoDias ?? 7;
    const itens = lista.dados?.itens ?? [];
    // pode pedir: aporte sem carta, ou com a carta recusada
    const podePedir = itens.filter((i) => !i.carta || i.carta.status === "recusada");
    const motivoBloqueio = lista.carregando
        ? null
        : itens.length === 0
          ? "Faça um aporte para solicitar: a carta fiança é pedida para um aporte com pagamento confirmado."
          : podePedir.length === 0
            ? "Todos os seus aportes já têm a carta fiança pedida ou disponível."
            : null;

    /** Pede a carta do aporte; devolve a mensagem de erro (ou null se deu certo). */
    const pedir = async (aporteId: string): Promise<string | null> => {
        setOcupado(aporteId);
        setAviso(null);
        try {
            await api("POST", "/cartas-fianca", { aporteId });
            setAviso({ sev: "success", texto: `Carta fiança solicitada. Ela fica disponível aqui em até ${prazo} dias, assim que a seguradora emitir.` });
            await lista.recarregar();
            return null;
        } catch (e) {
            const texto = e instanceof ErroApi ? e.message : "Não foi possível solicitar.";
            setAviso({ sev: "error", texto });
            return texto;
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
                <Button
                    label="Solicitar carta fiança"
                    icon="pi pi-send"
                    className="elev-btn-neon"
                    disabled={!!motivoBloqueio || lista.carregando}
                    aria-describedby={motivoBloqueio ? "carta-bloqueio" : undefined}
                    onClick={() => setEscolhendo(true)}
                />
            </div>
            {motivoBloqueio && itens.length > 0 && (
                <p className="elev-muted elev-carta-bloqueio" id="carta-bloqueio">
                    {motivoBloqueio}
                </p>
            )}
            <p className="elev-muted elev-carta-aviso">
                <i className="pi pi-info-circle" aria-hidden="true" /> A carta-fiança será disponibilizada em até {prazo} dias para download nesta área assim que emitida pela seguradora.
            </p>
            {lista.erro && <Message severity="error" text={lista.erro} />}
            {aviso && <Message severity={aviso.sev} text={aviso.texto} className="elev-msg-bloco" role="status" />}
            {!lista.carregando && !lista.erro && itens.length === 0 && (
                <p className="elev-vazio" id="carta-bloqueio">
                    Você ainda não tem aporte com pagamento confirmado. Faça um aporte para solicitar a carta fiança.
                </p>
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
            {escolhendo && (
                <EscolherAporte
                    opcoes={podePedir}
                    prazo={prazo}
                    onFechar={() => setEscolhendo(false)}
                    onPedir={async (aporteId) => {
                        const erro = await pedir(aporteId);
                        if (!erro) setEscolhendo(false);
                        return erro;
                    }}
                />
            )}
        </section>
    );
};

/** Janela do botão do topo: a pessoa escolhe para qual aporte quer a carta (já vem marcado o primeiro). */
const EscolherAporte = ({
    opcoes,
    prazo,
    onFechar,
    onPedir,
}: {
    opcoes: MinhasCartas["itens"];
    prazo: number;
    onFechar: () => void;
    onPedir: (aporteId: string) => Promise<string | null>;
}) => {
    const [escolhido, setEscolhido] = useState(opcoes[0]?.aporteId ?? "");
    const [enviando, setEnviando] = useState(false);
    const [erro, setErro] = useState<string | null>(null);
    const enviar = async (e: FormEvent) => {
        e.preventDefault();
        if (!escolhido) return setErro("Escolha o aporte.");
        setEnviando(true);
        setErro(await onPedir(escolhido));
        setEnviando(false);
    };
    return (
        <Dialog visible onHide={onFechar} header="Solicitar carta fiança" className="elev-dialog" style={{ width: "min(480px, 94vw)" }}>
            <form onSubmit={enviar} noValidate>
                <fieldset className="elev-carta-opcoes">
                    <legend className="elev-muted">Para qual aporte?</legend>
                    {opcoes.map((o) => (
                        <label key={o.aporteId} className={`elev-carta-opcao${escolhido === o.aporteId ? " is-escolhida" : ""}`}>
                            <input type="radio" name="carta-aporte" value={o.aporteId} checked={escolhido === o.aporteId} onChange={() => setEscolhido(o.aporteId)} />
                            <span className="elev-carta-info">
                                <strong className="elev-forte">{reais(o.valorCentavos)}</strong>
                                <span className="elev-muted">
                                    Aporte de {dataBr(o.dataAporte)}
                                    {o.carta?.status === "recusada" ? " · pedido anterior recusado" : ""}
                                </span>
                            </span>
                        </label>
                    ))}
                </fieldset>
                <p className="elev-muted">A carta fica disponível nesta área em até {prazo} dias, assim que a seguradora emitir.</p>
                {erro && (
                    <small className="elev-erro-campo" role="alert">
                        {erro}
                    </small>
                )}
                <div className="elev-botoes">
                    <Button type="button" label="Voltar" text onClick={onFechar} />
                    <Button type="submit" label="Solicitar" icon="pi pi-send" className="elev-btn-neon" loading={enviando} />
                </div>
            </form>
        </Dialog>
    );
};
