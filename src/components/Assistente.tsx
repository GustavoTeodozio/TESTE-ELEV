import { type FormEvent, useEffect, useRef, useState } from "react";
import { Button } from "primereact/button";
import { InputText } from "primereact/inputtext";
import { type Fonte, type Resposta, responder, SUGESTOES_INICIAIS } from "../assistente";
import { brl, meses } from "../data";
import { CUSTO_FINANCEIRO_TOTAL, OBRIGACAO_INVESTIDORES } from "../operacao";

type Mensagem = { id: number; autor: "voce"; texto: string } | { id: number; autor: "assistente"; resposta: Resposta };

/** Pergunta vinda de fora (clique num ponto do gráfico). `n` muda a cada pedido. */
export type PerguntaExterna = { texto: string; n: number };

const pct = (v: number) => `${(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

/** Barra de margem com as marcas de 18% (investidores) e 30,5% (custo total). */
const BarraMargem = ({ base, simulado }: { base: number; simulado: number }) => {
    const escala = (v: number) => `${Math.min(Math.max(v / 0.6, 0), 1) * 100}%`;
    const cor = simulado >= CUSTO_FINANCEIRO_TOTAL ? "var(--elev-green)" : simulado >= OBRIGACAO_INVESTIDORES ? "var(--elev-gold)" : "var(--elev-red)";
    return (
        <div className="elev-margem" aria-hidden="true">
            <div className="elev-margem-trilho">
                <span className="elev-margem-base" style={{ left: escala(base) }} />
                <span className="elev-margem-valor" style={{ width: escala(simulado), background: cor }} />
                <span className="elev-margem-marca" style={{ left: escala(OBRIGACAO_INVESTIDORES) }} />
                <span className="elev-margem-marca forte" style={{ left: escala(CUSTO_FINANCEIRO_TOTAL) }} />
            </div>
            <div className="elev-margem-legenda">
                <span>0%</span>
                <span>18% investidores</span>
                <span>30,5% custo total</span>
                <span>60%</span>
            </div>
        </div>
    );
};

const BotaoFonte = ({ f, onAbrir }: { f: Fonte; onAbrir?: (f: Fonte) => void }) => (
    <button type="button" className="elev-fonte" onClick={() => onAbrir?.(f)}>
        <i className={f.tipo === "lancamento" ? "pi pi-receipt" : "pi pi-megaphone"} aria-hidden="true" />
        <span className="elev-fonte-texto">
            <span className="elev-fonte-tipo">
                {f.tipo === "lancamento" ? "Lançamento" : "Comunicado"} • {meses[f.mes]}
            </span>
            {f.rotulo}
        </span>
        {f.valor !== undefined && f.valor !== 0 && <span className={`elev-fonte-valor ${f.valor < 0 ? "neg" : "pos"}`}>{brl(f.valor)}</span>}
    </button>
);

export const Assistente = ({
    pergunta,
    onPerguntaAtendida,
    onAbrirFonte,
    altura,
}: {
    pergunta?: PerguntaExterna | null;
    onPerguntaAtendida?: () => void;
    onAbrirFonte?: (f: Fonte) => void;
    altura?: number | string;
}) => {
    const [msgs, setMsgs] = useState<Mensagem[]>([
        {
            id: 0,
            autor: "assistente",
            resposta: {
                texto: ["Olá! Eu explico sua carteira com base nos lançamentos e comunicados. Também simulo cenários de preço por marca e tipo de veículo, de manutenção e de tempo parado."],
                fontes: [],
                sugestoes: SUGESTOES_INICIAIS,
            },
        },
    ]);
    const [texto, setTexto] = useState("");
    const logRef = useRef<HTMLDivElement>(null);
    const seq = useRef(1);

    const enviar = (q: string) => {
        const limpa = q.trim();
        if (!limpa) return;
        const a = seq.current++;
        const b = seq.current++;
        setMsgs((m) => [...m, { id: a, autor: "voce", texto: limpa }, { id: b, autor: "assistente", resposta: responder(limpa) }]);
        setTexto("");
    };

    // pergunta disparada pelo gráfico
    const ultimaExterna = useRef(0);
    useEffect(() => {
        if (pergunta && pergunta.n !== ultimaExterna.current) {
            ultimaExterna.current = pergunta.n;
            enviar(pergunta.texto);
            onPerguntaAtendida?.();
        }
    }, [pergunta]);

    useEffect(() => {
        const el = logRef.current;
        if (el) el.scrollTop = el.scrollHeight;
    }, [msgs]);

    const submeter = (e: FormEvent) => {
        e.preventDefault();
        enviar(texto);
    };
    const ultimaResposta = [...msgs].reverse().find((m) => m.autor === "assistente");

    return (
        <div className="elev-assistente" style={{ height: altura }}>
            <div ref={logRef} className="elev-chat" role="log" aria-live="polite" aria-label="Conversa com o assistente" tabIndex={0}>
                {msgs.map((m) =>
                    m.autor === "voce" ? (
                        <div key={m.id} className="elev-msg voce">
                            <span className="p-hidden-accessible">Você: </span>
                            {m.texto}
                        </div>
                    ) : (
                        <div key={m.id} className="elev-msg assistente">
                            <span className="p-hidden-accessible">Assistente: </span>
                            {m.resposta.texto.map((p, i) => (
                                <p key={i}>{p}</p>
                            ))}
                            {m.resposta.cenario && <BarraMargem base={m.resposta.cenario.base.margem} simulado={m.resposta.cenario.simulado.margem} />}
                            {m.resposta.cenario && (
                                <p className="elev-msg-nota">
                                    Margem projetada: {pct(m.resposta.cenario.base.margem)} → <strong>{pct(m.resposta.cenario.simulado.margem)}</strong>
                                </p>
                            )}
                            {m.resposta.fontes.length > 0 && (
                                <div className="elev-fontes">
                                    <div className="elev-fontes-titulo">Fontes</div>
                                    {m.resposta.fontes.map((f) => (
                                        <BotaoFonte key={f.id} f={f} onAbrir={onAbrirFonte} />
                                    ))}
                                </div>
                            )}
                        </div>
                    ),
                )}
            </div>

            {ultimaResposta?.autor === "assistente" && ultimaResposta.resposta.sugestoes && (
                <div className="elev-sugestoes" aria-label="Sugestões de pergunta">
                    {ultimaResposta.resposta.sugestoes.map((s) => (
                        <button key={s} type="button" className="elev-chip" onClick={() => enviar(s)}>
                            {s}
                        </button>
                    ))}
                </div>
            )}

            <form className="elev-chat-form" onSubmit={submeter}>
                <label htmlFor="pergunta-assistente" className="p-hidden-accessible">
                    Pergunte sobre sua carteira
                </label>
                <InputText id="pergunta-assistente" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Ex.: e se o elétrico da BYD subir 10%?" autoComplete="off" />
                <Button type="submit" icon="pi pi-send" className="elev-btn-light" aria-label="Enviar pergunta" disabled={!texto.trim()} />
            </form>
        </div>
    );
};
