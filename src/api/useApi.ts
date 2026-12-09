import { useCallback, useEffect, useState } from "react";
import { ErroApi } from "./cliente";

/** Carrega dados da API com estados de carregando/erro e uma função para recarregar. */
export const useApi = <T,>(carregar: () => Promise<T>, deps: unknown[] = []) => {
    const [dados, setDados] = useState<T | null>(null);
    const [erro, setErro] = useState<string | null>(null);
    const [carregando, setCarregando] = useState(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const executar = useCallback(carregar, deps);

    const recarregar = useCallback(async () => {
        setCarregando(true);
        setErro(null);
        try {
            setDados(await executar());
        } catch (e) {
            setErro(e instanceof ErroApi ? e.message : "Não foi possível carregar.");
        } finally {
            setCarregando(false);
        }
    }, [executar]);

    useEffect(() => {
        void recarregar();
    }, [recarregar]);

    return { dados, erro, carregando, recarregar };
};
