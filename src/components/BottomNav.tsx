import { useState } from "react";
import { Avatar } from "primereact/avatar";
import { Sidebar } from "primereact/sidebar";
import { NOME_PERFIL, type Usuario } from "../api/tipos";
import { gruposDoMenu, menuDoPerfil, type PageId } from "../navegacao";
import { iniciais } from "./IconRail";

/** Itens bloqueados, que nem abrem (como no menu lateral). */
const BLOQUEADOS = [
    { label: "Premiações", icon: "pi pi-gift" },
];

/** Abas do rodapé (celular): até 4 páginas + "Mais", como recomendam iOS e Android. */
export const BottomNav = ({ page, onChange, usuario, onSair }: { page: PageId; onChange: (p: PageId) => void; usuario: Usuario; onSair: () => void }) => {
    const [maisAberto, setMaisAberto] = useState(false);
    const itens = menuDoPerfil(usuario.perfil);
    const grupos = gruposDoMenu(usuario.perfil);
    // admin: as abas são as telas de administração e a área do investidor fica em "Mais", num bloco próprio.
    // demais perfis: as 4 primeiras páginas (o investidor não tem "Meus licenciados": a 4ª aba é a próxima do menu)
    const abas = grupos.length > 1 ? grupos[0].itens.slice(0, 4) : itens.slice(0, 4);
    const extras = itens.filter((i) => !abas.includes(i));
    // os itens "em breve" (ex.: Assistente IA) vão para um bloco próprio no fim, como no menu lateral
    const blocosExtras = grupos
        .map((g) => ({ ...g, itens: g.itens.filter((i) => extras.includes(i) && !i.emBreve) }))
        .filter((g) => g.itens.length > 0);
    const emBreve = extras.filter((i) => i.emBreve);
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
                        key={a.label}
                        type="button"
                        className={`elev-tab ${page === a.id ? "is-active" : ""}`}
                        aria-current={page === a.id ? "page" : undefined}
                        aria-label={a.label}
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
                {blocosExtras.map((g) => (
                    <div key={g.id} className={`elev-sheet-grupo elev-sheet-grupo-${g.id}`}>
                        {g.titulo && (
                            <p className="elev-sheet-grupo-titulo" id={`folha-grupo-${g.id}`}>
                                <i className={g.icone} aria-hidden="true" />
                                {g.titulo}
                            </p>
                        )}
                        <ul className="elev-sheet-list" aria-labelledby={g.titulo ? `folha-grupo-${g.id}` : undefined}>
                            {g.itens.map((e) => (
                                <li key={e.label}>
                                    <button type="button" className={`elev-sheet-item ${page === e.id ? "is-active" : ""}`} aria-current={page === e.id ? "page" : undefined} onClick={() => ir(e.id)}>
                                        <i className={e.icon} aria-hidden="true" />
                                        {e.label}
                                        <i className="pi pi-angle-right" aria-hidden="true" />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </div>
                ))}
                {(usuario.perfil !== "admin" || emBreve.length > 0) && (
                    <ul className="elev-sheet-list elev-sheet-embreve" aria-label="Em breve">
                        {usuario.perfil !== "admin" &&
                            BLOQUEADOS.map((b) => (
                                <li key={b.label}>
                                    {/* bloqueado por enquanto: não abre nada */}
                                    <div className="elev-sheet-item elev-sheet-item-embreve" aria-disabled="true">
                                        <i className={b.icon} aria-hidden="true" />
                                        {b.label}
                                        <span className="elev-rail-embreve-chip">Em breve</span>
                                    </div>
                                </li>
                            ))}
                        {emBreve.map((e) => (
                            <li key={e.label}>
                                <button type="button" className={`elev-sheet-item ${page === e.id ? "is-active" : ""}`} aria-current={page === e.id ? "page" : undefined} onClick={() => ir(e.id)}>
                                    <i className={e.icon} aria-hidden="true" />
                                    {e.label}
                                    <span className="elev-rail-embreve-chip elev-sheet-chip" aria-hidden="true">
                                        Em breve
                                    </span>
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
                <ul className="elev-sheet-list">
                    <li>
                        <button
                            type="button"
                            className={`elev-sheet-item ${page === "configuracoes" ? "is-active" : ""}`}
                            aria-current={page === "configuracoes" ? "page" : undefined}
                            onClick={() => ir("configuracoes")}
                        >
                            <i className="pi pi-cog" aria-hidden="true" />
                            Configurações
                            <i className="pi pi-angle-right" aria-hidden="true" />
                        </button>
                    </li>
                </ul>
                <div className="elev-sheet-user">
                    <Avatar label={iniciais(usuario.nome)} shape="circle" aria-hidden="true" />
                    <div>
                        <strong>{usuario.nome}</strong>
                        <div className="elev-muted" style={{ fontSize: 13 }}>
                            {NOME_PERFIL[usuario.perfil]}
                        </div>
                    </div>
                    <button
                        type="button"
                        className="elev-sheet-sair"
                        onClick={() => {
                            setMaisAberto(false);
                            onSair();
                        }}
                    >
                        <i className="pi pi-sign-out" aria-hidden="true" />
                        Sair
                    </button>
                </div>
            </Sidebar>
        </>
    );
};
