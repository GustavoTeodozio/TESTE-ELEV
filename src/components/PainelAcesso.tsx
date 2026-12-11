import { type ReactNode, useEffect, useRef, useState } from "react";

/** Mensagens do painel, na ordem do vídeo elev-painel-login.mp4 (23 s, em loop). `ate` = segundo em que a cena termina. */
const CENAS = [
    { ate: 6, lote: "Lote AU", titulo: "Ouro que protege o seu patrimônio.", texto: "Um ativo real, que atravessa crises e gerações." },
    { ate: 11.5, lote: "Lote AUTO", titulo: "Veículos que giram e rendem.", texto: "Frota com demanda constante, do pátio para a estrada." },
    { ate: 17, lote: "Lote MOBI", titulo: "Máquinas que movem obras.", texto: "Maquinário alugado para quem constrói o país." },
    { ate: Infinity, lote: "Lote IMB", titulo: "Imóveis que valorizam com o tempo.", texto: "Tijolo de verdade, com renda e segurança." },
] as const;

const cenaNoTempo = (t: number) => Math.max(0, CENAS.findIndex((c) => t < c.ate));

const useMidia = (consulta: string) => {
    const [ok, setOk] = useState(() => typeof matchMedia !== "undefined" && matchMedia(consulta).matches);
    useEffect(() => {
        const m = matchMedia(consulta);
        const mudou = () => setOk(m.matches);
        m.addEventListener("change", mudou);
        return () => m.removeEventListener("change", mudou);
    }, [consulta]);
    return ok;
};

/**
 * Painel esquerdo das telas de acesso (login, cadastro, criar senha): vídeo dos lotes em loop, sem áudio,
 * com a mensagem trocando junto com a cena. No celular o painel some (e o vídeo nem é carregado);
 * com "reduzir movimento" o vídeo fica parado na primeira cena.
 */
const PainelVideo = () => {
    const desktop = useMidia("(min-width: 901px)");
    const calmo = useMidia("(prefers-reduced-motion: reduce)");
    const video = useRef<HTMLVideoElement>(null);
    const [cena, setCena] = useState(0);

    useEffect(() => {
        const v = video.current;
        if (!v) return;
        if (calmo) {
            v.pause();
            v.currentTime = 0;
            setCena(0);
        } else void v.play().catch(() => undefined);
    }, [calmo, desktop]);

    if (!desktop) return null;
    const c = CENAS[cena]!;
    return (
        <section className="elev-acesso-painel" aria-label="ELEV Investing">
            <video
                ref={video}
                className="elev-acesso-video"
                src="/brand/elev-painel-login.mp4"
                autoPlay={!calmo}
                muted
                loop
                playsInline
                preload="auto"
                aria-hidden="true"
                tabIndex={-1}
                onTimeUpdate={(e) => {
                    const i = cenaNoTempo(e.currentTarget.currentTime);
                    if (i !== cena) setCena(i);
                }}
            />
            <div className="elev-acesso-veu" aria-hidden="true" />
            <img className="elev-acesso-logo" src="/brand/elev-logo.png" alt="ELEV Investing" width={180} height={68} />
            <div className="elev-acesso-mensagem" key={cena} aria-live="off">
                <p className="elev-acesso-lote">{c.lote}</p>
                <p className="elev-acesso-titulo">{c.titulo}</p>
                <p className="elev-acesso-texto">{c.texto}</p>
            </div>
        </section>
    );
};

/** Moldura das telas públicas de acesso: vídeo à esquerda, formulário à direita. */
export const MolduraAcesso = ({ children, largo }: { children: ReactNode; largo?: boolean }) => (
    <div className={`elev-acesso${largo ? " is-largo" : ""}`}>
        <PainelVideo />
        <main className="elev-acesso-area">
            <img className="elev-acesso-logo-celular" src="/brand/elev-logo.png" alt="ELEV Investing" width={150} height={56} />
            {children}
        </main>
    </div>
);
