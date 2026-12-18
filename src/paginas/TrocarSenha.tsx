import { type FormEvent, useState } from "react";
import { Button } from "primereact/button";
import { Message } from "primereact/message";
import { Password } from "primereact/password";
import { api, ErroApi } from "../api/cliente";
import type { Usuario } from "../api/tipos";
import { MolduraAcesso } from "../components/PainelAcesso";
import { useSessao } from "../sessao";
import { regrasSenha } from "./DefinirSenha";

/**
 * Primeiro acesso com a senha provisória que chegou por e-mail: a pessoa cria a própria senha antes de ver o painel.
 * O servidor também barra o resto da API até a troca (403 "trocar_senha").
 */
export const PaginaTrocarSenha = ({ usuario, onSair }: { usuario: Usuario; onSair: () => void }) => {
    const { senhaTrocada } = useSessao();
    const [atual, setAtual] = useState("");
    const [senha, setSenha] = useState("");
    const [confirmacao, setConfirmacao] = useState("");
    const [erro, setErro] = useState<string | null>(null);
    const [enviando, setEnviando] = useState(false);

    const salvar = async (e: FormEvent) => {
        e.preventDefault();
        setErro(null);
        if (!atual) return setErro("Informe a senha que chegou no seu e-mail.");
        const falha = regrasSenha(senha, usuario.email).find((r) => !r.ok);
        if (falha) return setErro(`A senha nova não atende: ${falha.texto.toLowerCase()}.`);
        if (senha === atual) return setErro("A senha nova precisa ser diferente da que chegou no e-mail.");
        if (senha !== confirmacao) return setErro("As senhas não conferem.");
        setEnviando(true);
        try {
            await api("POST", "/conta/senha", { senhaAtual: atual, novaSenha: senha });
            senhaTrocada();
        } catch (err) {
            setErro(err instanceof ErroApi ? (Object.values(err.campos)[0] ?? err.message) : "Não foi possível salvar.");
        } finally {
            setEnviando(false);
        }
    };

    return (
        <MolduraAcesso>
            <div className="elev-publica-card">
                <form onSubmit={salvar} noValidate aria-labelledby="trocar-titulo">
                    <p className="elev-acesso-eyebrow">Primeiro acesso</p>
                    <h1 id="trocar-titulo">Crie a sua senha</h1>
                    <p className="elev-muted">
                        Bem-vindo, {usuario.nome.split(" ")[0]}. Para proteger a sua conta, troque a senha provisória que chegou em{" "}
                        <strong className="elev-destaque">{usuario.email}</strong> por uma senha só sua.
                    </p>
                    {erro && <Message severity="error" text={erro} className="elev-msg-bloco" />}
                    <div className="elev-field">
                        <label htmlFor="senha-provisoria">Senha que chegou no e-mail</label>
                        <Password
                            inputId="senha-provisoria"
                            value={atual}
                            onChange={(e) => setAtual(e.target.value)}
                            toggleMask
                            feedback={false}
                            autoComplete="current-password"
                            className="elev-login-senha"
                        />
                    </div>
                    <div className="elev-field">
                        <label htmlFor="nova-senha">Nova senha</label>
                        <Password
                            inputId="nova-senha"
                            value={senha}
                            onChange={(e) => setSenha(e.target.value)}
                            toggleMask
                            feedback={false}
                            autoComplete="new-password"
                            className="elev-login-senha"
                            aria-describedby="regras-senha"
                        />
                    </div>
                    <ul id="regras-senha" className="elev-regras-senha" aria-label="Regras da senha">
                        {regrasSenha(senha, usuario.email).map((r) => (
                            <li key={r.texto} className={r.ok ? "is-ok" : ""}>
                                <i className={`pi ${r.ok ? "pi-check" : "pi-circle"}`} aria-hidden="true" />
                                {r.texto}
                                <span className="p-hidden-accessible">{r.ok ? " (atendida)" : " (pendente)"}</span>
                            </li>
                        ))}
                    </ul>
                    <div className="elev-field">
                        <label htmlFor="confirmar-senha">Confirme a nova senha</label>
                        <Password
                            inputId="confirmar-senha"
                            value={confirmacao}
                            onChange={(e) => setConfirmacao(e.target.value)}
                            toggleMask
                            feedback={false}
                            autoComplete="new-password"
                            className="elev-login-senha"
                        />
                    </div>
                    <Button type="submit" label="Salvar e entrar" loading={enviando} className="elev-btn-light elev-btn-largo" />
                    <p className="elev-acesso-nota">
                        <button type="button" className="elev-login-link" onClick={onSair}>
                            Sair
                        </button>
                    </p>
                </form>
            </div>
        </MolduraAcesso>
    );
};
