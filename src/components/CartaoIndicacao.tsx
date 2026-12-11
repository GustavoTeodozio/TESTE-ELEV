import { useState } from "react";
import { Button } from "primereact/button";
import { Dialog } from "primereact/dialog";
import { api } from "../api/cliente";
import { type LinksConvite, type Usuario } from "../api/tipos";
import { useApi } from "../api/useApi";

/** Link sem "https://", para caber no cartão do menu (o completo vai para a área de transferência). */
const linkCurto = (link: string) => link.replace(/^https?:\/\//, "");

/** Consultor: o próprio link de indicação, com "Copiar link" à mão em qualquer página. */
const LinkDoConsultor = () => {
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

/** Investidor: convite para virar consultor e receber sobre o rendimento de quem indicar. */
const IndiqueEGanhe = () => {
    const [aberto, setAberto] = useState(false);
    return (
        <section className="elev-rail-cartao" aria-labelledby="rail-indique-titulo">
            <h2 className="elev-rail-cartao-titulo" id="rail-indique-titulo">
                Indique e ganhe
            </h2>
            <p className="elev-rail-cartao-texto">Vire consultor e receba sobre o rendimento de quem você indicar.</p>
            <Button label="Indique agora" outlined className="elev-btn-ouro elev-rail-cartao-btn" onClick={() => setAberto(true)} />
            <Dialog visible={aberto} onHide={() => setAberto(false)} header="Indique e ganhe" className="elev-dialog" style={{ width: "min(480px, 94vw)" }} appendTo={document.body}>
                <p>Quem indica pela ELEV recebe uma parte do rendimento dos investidores que trouxer:</p>
                <ul className="elev-lista-regras">
                    <li>5% do aporte, uma vez, mais 20% do rendimento mensal por 12 meses;</li>
                    <li>15% e 10% do rendimento quando quem você indicou também indica.</li>
                </ul>
                <p className="elev-muted">
                    Para ter o seu link de indicação, a conta precisa ser de consultor. Fale com o seu consultor ou com a ELEV para mudar o seu perfil.
                </p>
                <div className="elev-botoes">
                    <Button type="button" label="Entendi" className="elev-btn-light" onClick={() => setAberto(false)} />
                </div>
            </Dialog>
        </section>
    );
};

/** Cartão do menu lateral (só no computador): link do consultor ou "Indique e ganhe" do investidor. */
export const CartaoIndicacao = ({ usuario }: { usuario: Usuario }) =>
    usuario.perfil === "consultor" ? <LinkDoConsultor /> : usuario.perfil === "usuario" ? <IndiqueEGanhe /> : null;
