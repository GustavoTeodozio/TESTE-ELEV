import { useState } from "react";
import { Avatar } from "primereact/avatar";
import { Sidebar } from "primereact/sidebar";
import type { PageId } from "./IconRail";

/** Abas do rodapé (celular): no máximo 5, como recomendam iOS e Android. */
const abas: { id: PageId; icon: string; curto: string; nome: string }[] = [
    { id: "overview", icon: "pi pi-home", curto: "Visão geral", nome: "Visão geral" },
    { id: "investimentos", icon: "pi pi-wallet", curto: "Investimentos", nome: "Meus investimentos" },
    { id: "assistente", icon: "pi pi-sparkles", curto: "Assistente", nome: "Assistente" },
    { id: "equipe", icon: "pi pi-users", curto: "Equipe", nome: "Minha equipe" },
];

/** O restante vai para a folha "Mais". */
const extras: { id: PageId; icon: string; nome: string }[] = [
    { id: "rentabilidade", icon: "pi pi-chart-line", nome: "Rentabilidade" },
    { id: "simulador", icon: "pi pi-calculator", nome: "Simulador" },
    { id: "extratos", icon: "pi pi-list", nome: "Extratos" },
];

export const BottomNav = ({ page, onChange }: { page: PageId; onChange: (p: PageId) => void }) => {
    const [maisAberto, setMaisAberto] = useState(false);
    const emExtras = extras.some((e) => e.id === page);

    const ir = (p: PageId) => {
        setMaisAberto(false);
        onChange(p);
        window.scrollTo({ top: 0 });
    };

    return (
        <>
            <nav className="elev-tabbar" aria-label="Navegação principal">
                {abas.map((a) => (
                    <button
                        key={a.id}
                        type="button"
                        className={`elev-tab ${page === a.id ? "is-active" : ""}`}
                        aria-current={page === a.id ? "page" : undefined}
                        aria-label={a.nome}
                        onClick={() => ir(a.id)}
                    >
                        <i className={a.icon} aria-hidden="true" />
                        <span aria-hidden="true">{a.curto}</span>
                    </button>
                ))}
                <button
                    type="button"
                    className={`elev-tab ${emExtras || maisAberto ? "is-active" : ""}`}
                    aria-haspopup="dialog"
                    aria-expanded={maisAberto}
                    onClick={() => setMaisAberto(true)}
                >
                    <i className="pi pi-bars" aria-hidden="true" />
                    <span>Mais</span>
                </button>
            </nav>

            <Sidebar
                visible={maisAberto}
                position="bottom"
                onHide={() => setMaisAberto(false)}
                className="elev-sheet"
                blockScroll
                header={<span className="elev-sheet-title">Mais opções</span>}
                pt={{ root: { role: "dialog", "aria-modal": true, "aria-label": "Mais opções" } as object }}
            >
                <ul className="elev-sheet-list">
                    {extras.map((e) => (
                        <li key={e.id}>
                            <button type="button" className={`elev-sheet-item ${page === e.id ? "is-active" : ""}`} aria-current={page === e.id ? "page" : undefined} onClick={() => ir(e.id)}>
                                <i className={e.icon} aria-hidden="true" />
                                {e.nome}
                                <i className="pi pi-angle-right" aria-hidden="true" />
                            </button>
                        </li>
                    ))}
                    <li>
                        <button type="button" className="elev-sheet-item">
                            <i className="pi pi-cog" aria-hidden="true" />
                            Configurações
                            <i className="pi pi-angle-right" aria-hidden="true" />
                        </button>
                    </li>
                </ul>
                <div className="elev-sheet-user">
                    <Avatar label="UD" shape="circle" aria-hidden="true" />
                    <div>
                        <strong>Usuário demo</strong>
                        <div className="elev-muted" style={{ fontSize: 13 }}>
                            Conta de demonstração
                        </div>
                    </div>
                    <button type="button" className="elev-sheet-sair" onClick={() => window.location.assign("/login")}>
                        <i className="pi pi-sign-out" aria-hidden="true" />
                        Sair
                    </button>
                </div>
            </Sidebar>
        </>
    );
};
