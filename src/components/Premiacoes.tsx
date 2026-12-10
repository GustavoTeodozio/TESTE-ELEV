import { useState } from "react";
import { Card } from "./ui";

/** Prêmios exibidos como "em breve": bloqueados, clicáveis, sem ação por enquanto. */
const PREMIOS = [
    { nome: "Cruzeiro", icone: "pi pi-globe" },
    { nome: "Celular", icone: "pi pi-mobile" },
    { nome: "Notebook", icone: "pi pi-desktop" },
    { nome: "Viagem", icone: "pi pi-send" },
];

export const Premiacoes = () => {
    const [aviso, setAviso] = useState<string | null>(null);
    return (
        <Card title="Premiações">
            <p className="elev-muted" style={{ marginTop: -6 }}>
                Prêmios para quem investe e indica. As regras de cada um serão divulgadas em breve.
            </p>
            <ul className="elev-premios">
                {PREMIOS.map((p) => (
                    <li key={p.nome}>
                        <button type="button" className="elev-premio" aria-describedby="premios-aviso" onClick={() => setAviso(p.nome)}>
                            <span className="elev-premio-icone" aria-hidden="true">
                                <i className={p.icone} />
                                <i className="pi pi-lock elev-premio-cadeado" />
                            </span>
                            <span className="elev-premio-nome">{p.nome}</span>
                            <span className="elev-premio-selo">Em breve</span>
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
