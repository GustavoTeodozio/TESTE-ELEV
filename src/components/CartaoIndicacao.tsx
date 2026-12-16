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
