import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "primereact/button";
import { OverlayPanel } from "primereact/overlaypanel";
import { api } from "../api/cliente";
import type { Notificacao } from "../api/tipos";
import { navegar } from "../rotas";

type Resposta = { naoLidas: number; itens: Notificacao[] };

const INTERVALO_MS = 60_000;

const quando = (iso: string) => {
    const d = new Date(iso);
    const min = Math.round((Date.now() - d.getTime()) / 60_000);
    if (min < 1) return "agora";
    if (min < 60) return `há ${min} min`;
    if (min < 24 * 60) return `há ${Math.round(min / 60)} h`;
    return d.toLocaleDateString("pt-BR");
};

/**
 * Sino do cabeçalho: os avisos da conta (pagamento confirmado, aporte pago...).
 * Busca ao abrir a página e a cada minuto; ao abrir a lista, marca tudo como lido.
 */
export const Sino = ({ className }: { className: string }) => {
    const painel = useRef<OverlayPanel>(null);
    const [dados, setDados] = useState<Resposta>({ naoLidas: 0, itens: [] });

    const carregar = useCallback(() => {
        api<Resposta>("GET", "/notificacoes")
            .then(setDados)
            .catch(() => undefined); // sem aviso de erro: o sino só fica sem contador
    }, []);
    useEffect(() => {
        carregar();
        const id = window.setInterval(carregar, INTERVALO_MS);
        return () => window.clearInterval(id);
    }, [carregar]);

    const abrir = (e: React.MouseEvent) => {
        painel.current?.toggle(e);
        if (dados.naoLidas > 0) {
            api<Resposta>("POST", "/notificacoes/lidas")
                .then((r) => setDados({ ...r, itens: dados.itens })) // mantém o destaque dos novos enquanto a lista está aberta
                .catch(() => undefined);
        }
    };
    const ir = (caminho: string) => {
        painel.current?.hide();
        navegar(caminho);
    };

    const n = dados.naoLidas;
    return (
        <>
            <span className={`elev-sino ${className}`}>
                <Button
                    text
                    outlined
                    className="elev-btn-ghost"
                    icon="pi pi-bell"
                    aria-label={n ? `Notificações: ${n} ${n === 1 ? "nova" : "novas"}` : "Notificações"}
                    aria-haspopup="dialog"
                    onClick={abrir}
                />
                {n > 0 && (
                    <span className="elev-sino-contador" aria-hidden="true">
                        {n > 9 ? "9+" : n}
                    </span>
                )}
            </span>
            <OverlayPanel ref={painel} className="elev-sino-painel" aria-label="Notificações">
                <div className="elev-sino-topo">
                    <strong>Notificações</strong>
                    <button type="button" className="elev-sino-pref" onClick={() => ir("/configuracoes#notificacoes")}>
                        Preferências
                    </button>
                </div>
                {dados.itens.length === 0 ? (
                    <p className="elev-muted elev-sino-vazio">Nenhum aviso por enquanto.</p>
                ) : (
                    <ul className="elev-sino-lista">
                        {dados.itens.map((i) => (
                            <li key={i.id} className={i.lida ? "" : "is-nova"}>
                                <button type="button" onClick={() => i.link && ir(i.link)} disabled={!i.link}>
                                    <span className="elev-sino-titulo">{i.titulo}</span>
                                    <span className="elev-sino-texto">{i.texto}</span>
                                    <span className="elev-muted elev-sino-quando">{quando(i.criadoEm)}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </OverlayPanel>
        </>
    );
};
