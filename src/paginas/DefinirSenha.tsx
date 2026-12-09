import { type FormEvent, useState } from "react";
import { Button } from "primereact/button";
import { Message } from "primereact/message";
import { Password } from "primereact/password";
import { api, ErroApi } from "../api/cliente";
import { useApi } from "../api/useApi";
import { navegar } from "../rotas";

/** Página aberta pelo link enviado na aprovação (ou criação manual): a pessoa cria a própria senha. */
export const PaginaDefinirSenha = ({ token }: { token: string }) => {
    const alvo = useApi(() => api<{ nome: string; email: string }>("GET", `/auth/senha/${encodeURIComponent(token)}`), [token]);
    const [senha, setSenha] = useState("");
    const [confirmacao, setConfirmacao] = useState("");
    const [erro, setErro] = useState<string | null>(null);
    const [enviando, setEnviando] = useState(false);
    const [pronto, setPronto] = useState(false);

    const salvar = async (e: FormEvent) => {
        e.preventDefault();
        setErro(null);
        if (senha.length < 8) return setErro("A senha precisa de ao menos 8 caracteres.");
        if (senha !== confirmacao) return setErro("As senhas não conferem.");
        setEnviando(true);
        try {
            await api("POST", "/auth/senha", { token, senha });
            setPronto(true);
        } catch (err) {
            setErro(err instanceof ErroApi ? (Object.values(err.campos)[0] ?? err.message) : "Não foi possível salvar.");
        } finally {
            setEnviando(false);
        }
    };

    return (
        <div className="elev-publica">
            <img className="elev-publica-logo" src="/brand/elev-logo.png" alt="ELEV Investing" width={170} height={64} />
            <main className="elev-publica-card elev-publica-estreito">
                {alvo.erro && (
                    <>
                        <h1>Link inválido</h1>
                        <Message severity="warn" text={alvo.erro} />
                    </>
                )}
                {alvo.dados && pronto && (
                    <div className="elev-sucesso" role="status">
                        <span className="elev-login-icone" aria-hidden="true">
                            <i className="pi pi-check" />
                        </span>
                        <h1>Senha criada</h1>
                        <p>Pronto, {alvo.dados.nome.split(" ")[0]}. Agora é só entrar com seu e-mail e a nova senha.</p>
                        <Button label="Ir para o login" icon="pi pi-arrow-right" iconPos="right" className="elev-btn-light elev-btn-largo" onClick={() => navegar("/login")} />
                    </div>
                )}
                {alvo.dados && !pronto && (
                    <form onSubmit={salvar} noValidate aria-labelledby="senha-titulo">
                        <h1 id="senha-titulo">Crie sua senha</h1>
                        <p className="elev-muted">
                            Conta de <strong className="elev-destaque">{alvo.dados.email}</strong>. Use ao menos 8 caracteres.
                        </p>
                        {erro && <Message severity="error" text={erro} className="elev-msg-bloco" />}
                        <div className="elev-field">
                            <label htmlFor="nova-senha">Nova senha</label>
                            <Password inputId="nova-senha" value={senha} onChange={(e) => setSenha(e.target.value)} toggleMask feedback={false} autoComplete="new-password" className="elev-login-senha" />
                        </div>
                        <div className="elev-field">
                            <label htmlFor="confirmar-senha">Confirme a senha</label>
                            <Password inputId="confirmar-senha" value={confirmacao} onChange={(e) => setConfirmacao(e.target.value)} toggleMask feedback={false} autoComplete="new-password" className="elev-login-senha" />
                        </div>
                        <Button type="submit" label="Salvar senha" icon="pi pi-check" loading={enviando} className="elev-btn-light elev-btn-largo" />
                    </form>
                )}
            </main>
        </div>
    );
};
