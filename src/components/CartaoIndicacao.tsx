import { useState } from "react";
import { Button } from "primereact/button";
import { api } from "../api/cliente";
import { type LinksConvite, type Usuario } from "../api/tipos";
import { useApi } from "../api/useApi";

/** Link sem "https://", para caber no cartão do menu (o completo vai para a área de transferência). */
const linkCurto = (link: string) => link.replace(/^https?:\/\//, "");

/** O próprio link de indicação, com "Copiar link" à mão em qualquer página. */
const SeuLink = () => {
    const links = useApi(() => api<LinksConvite>("GET", "/equipe/links"));
    const [copiado, setCopiado] = useState(false);
    const link = links.dados?.link;
    const copiar = async () => {
        if (!link) return;
        try {
            await navigator.clipboard.writeText(link);
        } catch {
            // sem permissão de área de transferência: segue mostrando o link para copiar à mão
        }
        setCopiado(true);
        setTimeout(() => setCopiado(false), 2500);
    };
    return (
        <section className="elev-rail-cartao" aria-labelledby="rail-link-titulo">
            <h2 className="elev-rail-cartao-titulo" id="rail-link-titulo">
                Seu link de indicação
            </h2>
            <p className="elev-rail-cartao-link" title={link}>
                {link ? linkCurto(link) : links.erro ? "Link indisponível agora." : "Carregando…"}
            </p>
            <Button label={copiado ? "Copiado" : "Copiar link"} outlined className="elev-btn-ouro elev-rail-cartao-btn" disabled={!link} onClick={() => void copiar()} />
            <p className="elev-sr" aria-live="polite">
                {copiado ? "Link copiado para a área de transferência." : ""}
            </p>
        </section>
    );
};

/** Cartão do menu lateral (só no computador): o link de indicação de toda conta de investidor (perfil único). */
export const CartaoIndicacao = ({ usuario }: { usuario: Usuario }) => (usuario.perfil === "usuario" ? <SeuLink /> : null);

/**
 * O próprio link na Visão geral, só no celular e no tablet (no computador ele já fica no menu lateral).
 * Deixa claro que é o link da pessoa: quem repassa o link que recebeu manda os indicados para quem a convidou.
 */
export const LinkNaVisao = ({ usuario }: { usuario: Usuario }) => (usuario.perfil === "usuario" ? <LinkNaVisaoDoInvestidor /> : null);

const LinkNaVisaoDoInvestidor = () => {
    const links = useApi(() => api<LinksConvite>("GET", "/equipe/links"));
    const [copiado, setCopiado] = useState(false);
    const link = links.dados?.link;
    const whatsapp = link ? `https://wa.me/?text=${encodeURIComponent(`Faça seu cadastro na ELEV pelo meu link: ${link}`)}` : undefined;
    const copiar = async () => {
        if (!link) return;
        try {
            await navigator.clipboard.writeText(link);
        } catch {
            // sem permissão de área de transferência: o link segue à mostra para copiar à mão
        }
        setCopiado(true);
        setTimeout(() => setCopiado(false), 2500);
    };
    return (
        <section className="elev-card elev-link-visao" aria-labelledby="link-visao-titulo">
            <p className="elev-novo-aporte-eyebrow elev-eyebrow-ouro">Seu link de indicação</p>
            <h2 className="elev-card-title" id="link-visao-titulo">
                Envie este link, que é só seu
            </h2>
            <p className="elev-muted">Quem se cadastrar por ele entra para os seus microfranqueados ELEV. Não repasse o link que você recebeu: ele leva as pessoas para quem te convidou.</p>
            <p className="elev-link-visao-link">{link ? linkCurto(link) : links.erro ? "Link indisponível agora." : "Carregando…"}</p>
            <div className="elev-botoes">
                <Button label={copiado ? "Copiado" : "Copiar link"} icon={copiado ? "pi pi-check" : "pi pi-copy"} className="elev-btn-light" disabled={!link} onClick={() => void copiar()} />
                {whatsapp && (
                    <a className="p-button p-button-outlined elev-btn-ghost" href={whatsapp} target="_blank" rel="noopener noreferrer">
                        <i className="pi pi-whatsapp" aria-hidden="true" />
                        <span>Enviar pelo WhatsApp</span>
                    </a>
                )}
            </div>
            <p className="elev-sr" aria-live="polite">
                {copiado ? "Link copiado para a área de transferência." : ""}
            </p>
        </section>
    );
};
