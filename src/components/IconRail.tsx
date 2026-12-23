import { useEffect, useRef } from "react";
import { Avatar } from "primereact/avatar";
import { Button } from "primereact/button";
import { NOME_PERFIL, type Usuario } from "../api/tipos";
import { gruposDoMenu, type PageId } from "../navegacao";
import { CartaoIndicacao } from "./CartaoIndicacao";

export type { PageId } from "../navegacao";

export const iniciais = (nome: string) =>
    nome
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p[0]!.toUpperCase())
        .join("");

export const IconRail = ({ page, onChange, usuario, onSair }: { page: PageId; onChange: (p: PageId) => void; usuario: Usuario; onSair: () => void }) => {
    const navRef = useRef<HTMLElement>(null);
    const grupos = gruposDoMenu(usuario.perfil);

    // em telas menores o menu vira uma faixa que rola para o lado: mantém o item ativo à vista
    useEffect(() => {
        const nav = navRef.current;
        if (!nav || nav.scrollWidth <= nav.clientWidth) return;
        const ativo = nav.querySelector<HTMLElement>("[aria-current=page]");
        if (!ativo) return;
        const alvo = ativo.offsetLeft - (nav.clientWidth - ativo.offsetWidth) / 2;
        nav.scrollTo({ left: Math.max(0, alvo), behavior: "smooth" });
    }, [page]);

    return (
        <nav ref={navRef} className="elev-rail" aria-label="Navegação principal">
            <div className="elev-logo">
                {/* logo completo no menu lateral; só o "V" na barra do topo (tablet) */}
                <img className="elev-logo-completo" src="/brand/elev-logo.png" alt="ELEV Invest" width={280} height={108} />
                <img className="elev-logo-simbolo" src="/brand/elev-v.png" alt="ELEV Invest" width={40} height={40} />
            </div>
            <div className="elev-rail-menu">
            {grupos.map((g) => (
                <div
                    key={g.id}
                    className={`elev-rail-grupo elev-rail-grupo-${g.id}`}
                    role={g.titulo ? "group" : undefined}
                    aria-labelledby={g.titulo ? `menu-grupo-${g.id}` : undefined}
                >
                    {g.titulo && (
                        <p className="elev-rail-grupo-titulo" id={`menu-grupo-${g.id}`}>
                            <i className={g.icone} aria-hidden="true" />
                            {g.titulo}
                        </p>
                    )}
                    {g.itens.filter((i) => !i.emBreve).map((item) => (
                        <Button
                            key={item.label}
                            icon={item.icon}
                            label={item.label}
                            text
                            aria-current={page === item.id ? "page" : undefined}
                            className={`elev-rail-btn ${page === item.id ? "is-active" : ""}`}
                            onClick={() => onChange(item.id)}
                        />
                    ))}
                </div>
            ))}
            <div className="elev-rail-grupo elev-rail-grupo-embreve">
                {usuario.perfil !== "admin" && (
                    <>
                        <div className="elev-rail-embreve" aria-disabled="true" title="Premiações: em breve">
                            <i className="pi pi-gift" aria-hidden="true" />
                            <span className="elev-rail-embreve-rotulo">Premiações</span>
                            <span className="elev-rail-embreve-chip">Em breve</span>
                        </div>
                        <div className="elev-rail-embreve" aria-disabled="true" title="Carta fiança: em breve">
                            <i className="pi pi-file-check" aria-hidden="true" />
                            <span className="elev-rail-embreve-rotulo">Carta fiança</span>
                            <span className="elev-rail-embreve-chip">Em breve</span>
                        </div>
                    </>
                )}
                {grupos
                    .flatMap((g) => g.itens)
                    .filter((i) => i.emBreve)
                    .map((item) => (
                        <button
                            key={item.label}
                            type="button"
                            aria-current={page === item.id ? "page" : undefined}
                            className={`elev-rail-embreve elev-rail-embreve-link${page === item.id ? " is-active" : ""}`}
                            onClick={() => onChange(item.id)}
                        >
                            <i className={item.icon} aria-hidden="true" />
                            <span className="elev-rail-embreve-rotulo">{item.label}</span>
                            <span className="elev-rail-embreve-chip" aria-hidden="true">
                                Em breve
                            </span>
                        </button>
                    ))}
            </div>
            </div>
            <CartaoIndicacao usuario={usuario} />
            <div className="elev-rail-rodape">
            <Button
                icon="pi pi-cog"
                label="Configurações"
                text
                aria-current={page === "configuracoes" ? "page" : undefined}
                className={`elev-rail-btn ${page === "configuracoes" ? "is-active" : ""}`}
                onClick={() => onChange("configuracoes")}
            />
            <Button icon="pi pi-sign-out" label="Sair" text className="elev-rail-btn elev-rail-sair" onClick={onSair} />
            <div className="elev-rail-usuario" title={`${usuario.nome} • ${NOME_PERFIL[usuario.perfil]}`}>
                <Avatar label={iniciais(usuario.nome)} shape="circle" size="large" aria-hidden="true" />
                <div className="elev-rail-usuario-texto">
                    <strong>{usuario.nome}</strong>
                    <span className="elev-muted">{NOME_PERFIL[usuario.perfil]}</span>
                </div>
            </div>
            </div>
        </nav>
    );
};
