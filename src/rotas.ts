import { useEffect, useState } from "react";

/**
 * Navegação por URL (sem biblioteca): cada página tem um endereço próprio,
 * então dá para abrir direto, voltar e — importante — bloquear por perfil.
 */
const EVENTO = "elev:navegou";

export const navegar = (caminho: string, opcoes: { substituir?: boolean } = {}) => {
    if (caminho === location.pathname + location.search) return;
    if (opcoes.substituir) history.replaceState(null, "", caminho);
    else history.pushState(null, "", caminho);
    window.dispatchEvent(new Event(EVENTO));
};

/** Caminho atual (re-renderiza ao navegar ou ao usar voltar/avançar do navegador). */
export const useCaminho = () => {
    const ler = () => ({ caminho: location.pathname.replace(/\/+$/, "") || "/", busca: new URLSearchParams(location.search) });
    const [atual, setAtual] = useState(ler);
    useEffect(() => {
        const atualizar = () => setAtual(ler());
        window.addEventListener("popstate", atualizar);
        window.addEventListener(EVENTO, atualizar);
        return () => {
            window.removeEventListener("popstate", atualizar);
            window.removeEventListener(EVENTO, atualizar);
        };
    }, []);
    return atual;
};
