import { type FormEvent, useEffect, useRef, useState } from "react";
import { Button } from "primereact/button";
import { Checkbox } from "primereact/checkbox";
import { IconField } from "primereact/iconfield";
import { InputIcon } from "primereact/inputicon";
import { InputText } from "primereact/inputtext";
import { Message } from "primereact/message";
import { Password } from "primereact/password";
import { ErroApi } from "../api/cliente";
import { inicioDoPerfil } from "../navegacao";
import { navegar } from "../rotas";
import { useSessao } from "../sessao";

type Etapa = "entrar" | "recuperar" | "enviado";

/** Tela de login: entra pela API (sessão em cookie httpOnly). A recuperação de senha ainda é só visual
 *  (sem envio de e-mail na simulação: o administrador gera o link de nova senha). */
export const Login = () => {
    const [etapa, setEtapa] = useState<Etapa>("entrar");
    const [email, setEmail] = useState("");
    const [senha, setSenha] = useState("");
    const [lembrar, setLembrar] = useState(true);
    const [erro, setErro] = useState<string | null>(null);
    const [entrando, setEntrando] = useState(false);
    const sessao = useSessao();
    const titulo = useRef<HTMLHeadingElement>(null);
    const primeiraVez = useRef(true);

    // ao trocar de etapa, o foco vai para o título novo (leitor de tela anuncia a mudança)
    useEffect(() => {
        if (primeiraVez.current) {
            primeiraVez.current = false;
            return;
        }
        titulo.current?.focus();
    }, [etapa]);

    const entrar = async (e: FormEvent) => {
        e.preventDefault();
        setErro(null);
        if (!email.trim() || !senha) return setErro("Informe e-mail e senha.");
        setEntrando(true);
        try {
            const u = await sessao.entrar(email.trim(), senha);
            const voltar = new URLSearchParams(location.search).get("voltar");
            navegar(voltar?.startsWith("/") && !voltar.startsWith("//") ? voltar : inicioDoPerfil(u.perfil), { substituir: true });
        } catch (err) {
            setErro(err instanceof ErroApi ? err.message : "Não foi possível entrar.");
            setEntrando(false);
        }
    };
    const enviarLink = (e: FormEvent) => {
        e.preventDefault();
        setEtapa("enviado");
    };
    const campoEmail = (
        <>
            <label htmlFor="login-email">E-mail</label>
            <IconField iconPosition="left">
                <InputIcon className="pi pi-envelope" />
                <InputText
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    inputMode="email"
                    placeholder="voce@email.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                />
            </IconField>
        </>
    );
    const logo = <img className="elev-login-logo" src="/brand/elev-logo.png" alt="ELEV Investing" width={160} height={60} />;
    const voltar = (
        <button type="button" className="elev-login-voltar" onClick={() => setEtapa("entrar")}>
            <i className="pi pi-arrow-left" aria-hidden="true" /> Voltar para o login
        </button>
    );

    return (
        <div className="elev-login">
            <section className="elev-login-marca" aria-label="ELEV Investing">
                <img src="/brand/elev-logo.png" alt="ELEV Investing" width={280} height={105} />
                <p className="elev-login-slogan">Seu patrimônio, acompanhado de perto.</p>
                <ul className="elev-login-pontos">
                    <li>
                        <i className="pi pi-chart-line" aria-hidden="true" />
                        Rendimento e fechamento de cada mês
                    </li>
                    <li>
                        <i className="pi pi-sparkles" aria-hidden="true" />
                        Assistente que explica sua carteira
                    </li>
                    <li>
                        <i className="pi pi-shield" aria-hidden="true" />
                        Contrato de 12 meses, com tudo registrado
                    </li>
                </ul>
            </section>

            <main className="elev-login-area">
                {etapa === "entrar" && (
                    <form className="elev-login-card" onSubmit={entrar} aria-labelledby="login-titulo">
                        {logo}
                        <h1 id="login-titulo" ref={titulo} tabIndex={-1}>
                            Entrar na sua conta
                        </h1>
                        <p className="elev-muted">Acesse sua carteira e acompanhe seus resultados.</p>
                        {erro && <Message severity="error" text={erro} className="elev-msg-bloco" />}

                        {campoEmail}

                        <div className="elev-login-linha">
                            <label htmlFor="login-senha">Senha</label>
                            <button type="button" className="elev-login-link" onClick={() => setEtapa("recuperar")}>
                                Esqueci minha senha
                            </button>
                        </div>
                        <Password
                            inputId="login-senha"
                            value={senha}
                            onChange={(e) => setSenha(e.target.value)}
                            feedback={false}
                            toggleMask
                            autoComplete="current-password"
                            placeholder="Sua senha"
                            className="elev-login-senha"
                        />

                        <div className="elev-login-lembrar">
                            <Checkbox inputId="login-lembrar" checked={lembrar} onChange={(e) => setLembrar(!!e.checked)} />
                            <label htmlFor="login-lembrar">Manter conectado neste aparelho</label>
                        </div>

                        <Button type="submit" label="Entrar" icon="pi pi-arrow-right" iconPos="right" loading={entrando} className="elev-btn-light elev-login-entrar" />

                        <p className="elev-login-rodape">
                            Ainda não é investidor?{" "}
                            <a href="#" className="elev-login-link" onClick={(e) => e.preventDefault()}>
                                Fale com um consultor
                            </a>
                        </p>
                    </form>
                )}

                {etapa === "recuperar" && (
                    <form className="elev-login-card" onSubmit={enviarLink} aria-labelledby="login-titulo">
                        {logo}
                        <h1 id="login-titulo" ref={titulo} tabIndex={-1}>
                            Recuperar senha
                        </h1>
                        <p className="elev-muted">Informe o e-mail da sua conta. Vamos enviar um link para você criar uma nova senha.</p>

                        {campoEmail}

                        <Button type="submit" label="Enviar link de recuperação" icon="pi pi-send" iconPos="right" className="elev-btn-light elev-login-entrar" />
                        {voltar}
                    </form>
                )}

                {etapa === "enviado" && (
                    <div className="elev-login-card" role="region" aria-labelledby="login-titulo">
                        {logo}
                        <span className="elev-login-icone" aria-hidden="true">
                            <i className="pi pi-envelope" />
                        </span>
                        <h1 id="login-titulo" ref={titulo} tabIndex={-1}>
                            Verifique seu e-mail
                        </h1>
                        <p className="elev-muted">
                            Se houver uma conta com <strong className="elev-login-email">{email.trim() || "o e-mail informado"}</strong>, você vai receber um link para
                            criar uma nova senha. O link vale por 30 minutos.
                        </p>
                        <p className="elev-login-dica">Não chegou? Confira a caixa de spam ou envie de novo.</p>
                        <Button type="button" label="Reenviar e-mail" icon="pi pi-refresh" outlined className="elev-btn-ghost elev-login-entrar" />
                        {voltar}
                    </div>
                )}
                <p className="elev-login-seguro">
                    <i className="pi pi-lock" aria-hidden="true" /> Conexão segura
                </p>
            </main>
        </div>
    );
};
