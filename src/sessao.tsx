import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from "react";
import { api, ErroApi } from "./api/cliente";
import type { Usuario } from "./api/tipos";

type Sessao = {
    usuario: Usuario | null;
    carregando: boolean;
    erroConexao: string | null;
    entrar: (email: string, senha: string) => Promise<Usuario>;
    sair: () => Promise<void>;
    /** A senha provisória foi trocada: libera o painel. */
    senhaTrocada: () => void;
};

const Contexto = createContext<Sessao | null>(null);

/** Quem está logado (lido do servidor: a sessão é um cookie httpOnly, invisível ao JavaScript). */
export const SessaoProvider = ({ children }: { children: ReactNode }) => {
    const [usuario, setUsuario] = useState<Usuario | null>(null);
    const [carregando, setCarregando] = useState(true);
    const [erroConexao, setErroConexao] = useState<string | null>(null);

    useEffect(() => {
        api<{ usuario: Usuario }>("GET", "/auth/eu")
            .then((r) => setUsuario(r.usuario))
            .catch((e: unknown) => {
                if (e instanceof ErroApi && e.status === 0) setErroConexao(e.message);
                setUsuario(null);
            })
            .finally(() => setCarregando(false));
    }, []);

    const entrar = useCallback(async (email: string, senha: string) => {
        const r = await api<{ usuario: Usuario }>("POST", "/auth/login", { email, senha });
        setUsuario(r.usuario);
        setErroConexao(null);
        return r.usuario;
    }, []);

    const sair = useCallback(async () => {
        await api("POST", "/auth/logout").catch(() => undefined);
        setUsuario(null);
    }, []);

    const senhaTrocada = useCallback(() => setUsuario((u) => (u ? { ...u, trocarSenha: false } : u)), []);

    return <Contexto.Provider value={{ usuario, carregando, erroConexao, entrar, sair, senhaTrocada }}>{children}</Contexto.Provider>;
};

export const useSessao = () => {
    const s = useContext(Contexto);
    if (!s) throw new Error("useSessao fora do SessaoProvider");
    return s;
};
