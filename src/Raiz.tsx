import { useEffect } from "react";
import { Button } from "primereact/button";
import App from "./App";
import { Login } from "./components/Login";
import { inicioDoPerfil } from "./navegacao";
import { PaginaConvite } from "./paginas/Convite";
import { PaginaDefinirSenha } from "./paginas/DefinirSenha";
import { PaginaPrivacidade } from "./paginas/Privacidade";
import { PaginaTrocarSenha } from "./paginas/TrocarSenha";
import { navegar, useCaminho } from "./rotas";
import { useSessao } from "./sessao";

const Aguarde = ({ texto }: { texto: string }) => (
    <div className="elev-publica" role="status">
        <img className="elev-publica-logo" src="/brand/elev-logo.png" alt="ELEV Invest" width={170} height={66} />
        <p className="elev-muted">{texto}</p>
    </div>
);

/**
 * Endereço do login guardando para onde voltar depois de entrar.
 * Na página inicial fica só "/login"; nas outras, "/login?voltar=/rentabilidade" (a barra fica legível, sem %2F).
 */
const urlDeLogin = (destino: string) =>
    destino === "/" || destino === "" ? "/login" : `/login?voltar=${encodeURIComponent(destino).replace(/%2F/gi, "/")}`;

/** Decide o que mostrar: páginas públicas (login, convite, definir senha) ou o painel, que exige sessão. */
export const Raiz = () => {
    const { caminho, busca } = useCaminho();
    const { usuario, carregando, erroConexao, sair } = useSessao();

    const convite = caminho.match(/^\/convite\/([\w-]+)$/);
    const publica = caminho === "/login" || !!convite || caminho === "/definir-senha" || caminho === "/privacidade";

    useEffect(() => {
        if (carregando) return;
        if (!usuario && !publica && !erroConexao) navegar(urlDeLogin(caminho + location.search), { substituir: true });
        if (usuario && caminho === "/login") navegar(inicioDoPerfil(usuario.perfil), { substituir: true });
    }, [carregando, usuario, publica, caminho, erroConexao]);

    if (caminho === "/privacidade") return <PaginaPrivacidade />;
    if (convite) return <PaginaConvite codigo={convite[1]!} />;
    if (caminho === "/definir-senha") return <PaginaDefinirSenha token={busca.get("token") ?? ""} />;
    if (carregando) return <Aguarde texto="Carregando…" />;
    if (erroConexao && !usuario)
        return (
            <div className="elev-publica">
                <img className="elev-publica-logo" src="/brand/elev-logo.png" alt="ELEV Invest" width={170} height={66} />
                <main className="elev-publica-card elev-publica-estreito">
                    <h1>Sem conexão com o servidor</h1>
                    <p className="elev-muted">{erroConexao}</p>
                    <Button label="Tentar de novo" icon="pi pi-refresh" className="elev-btn-light" onClick={() => location.reload()} />
                </main>
            </div>
        );
    // entrou com a senha provisória do e-mail: cria a própria senha antes de ver o painel
    if (usuario?.trocarSenha) return <PaginaTrocarSenha usuario={usuario} onSair={() => void sair().then(() => navegar("/login", { substituir: true }))} />;
    if (caminho === "/login" || !usuario) return usuario ? <Aguarde texto="Entrando…" /> : <Login />;

    return (
        <App
            usuario={usuario}
            onSair={() => {
                void sair().then(() => navegar("/login", { substituir: true }));
            }}
        />
    );
};
