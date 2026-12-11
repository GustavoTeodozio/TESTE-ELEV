import { useState, type ReactNode } from "react";
import { Card } from "./ui";

/** Prêmios exibidos como "em breve": bloqueados, clicáveis, sem ação por enquanto. */
const PREMIOS: { nome: string; desenho: ReactNode }[] = [
    {
        nome: "Cruzeiro",
        desenho: (
            <>
                <path d="M2 20.5c1.7 1 3.3 1 5 0s3.3-1 5 0 3.3 1 5 0 3.3-1 5 0" />
                <path d="M4 17.5L3 13h18l-2 4.5" />
                <path d="M6 13V9.5h12V13" />
                <path d="M9 9.5V7h6v2.5" />
                <path d="M12 7V3.5" />
            </>
        ),
    },
    {
        nome: "Celular",
        desenho: (
            <>
                <rect x="6.5" y="2" width="11" height="20" rx="2.5" />
                <path d="M10.5 5h3M11 18.5h2" />
            </>
        ),
    },
    {
        nome: "Notebook",
        desenho: (
            <>
                <rect x="4" y="4" width="16" height="11" rx="1.5" />
                <path d="M2 19h20l-1.5-4h-17z" />
            </>
        ),
    },
    {
        nome: "Viagem",
        desenho: (
            <>
                <path d="M17.8 19.2L16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z" />
            </>
        ),
    },
];

export const Premiacoes = () => {
    const [aviso, setAviso] = useState<string | null>(null);
    return (
        <Card title="Premiações" actions={<span className="elev-selo-ouro">Em breve</span>}>
            <ul className="elev-premios">
                {PREMIOS.map((p) => (
                    <li key={p.nome}>
                        <button type="button" className="elev-premio" aria-describedby="premios-aviso" onClick={() => setAviso(p.nome)}>
                            <span className="elev-premio-icone" aria-hidden="true">
                                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
                                    {p.desenho}
                                </svg>
                            </span>
                            <span className="elev-premio-texto">
                                <span className="elev-premio-nome">{p.nome}</span>
                                <span className="elev-premio-selo">
                                    <i className="pi pi-lock elev-premio-cadeado" aria-hidden="true" /> Bloqueado
                                </span>
                            </span>
                        </button>
                    </li>
                ))}
            </ul>
            <p id="premios-aviso" className="elev-muted" role="status" style={{ fontSize: 13, margin: "12px 0 0", minHeight: "1.2em" }}>
                {aviso ? `${aviso}: prêmio bloqueado por enquanto. As regras serão divulgadas em breve.` : ""}
            </p>
        </Card>
    );
};
