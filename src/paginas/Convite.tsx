import { type FormEvent, useState } from "react";
import { Button } from "primereact/button";
import { Checkbox } from "primereact/checkbox";
import { Message } from "primereact/message";
import { api, ErroApi } from "../api/cliente";
import { useApi } from "../api/useApi";
import { DADOS_VAZIOS, FormDadosPessoais, montarFormulario } from "../components/FormDadosPessoais";

type InfoConvite = { tipo: "consultor" | "investidor"; linkGeral: boolean; convidadoPor: string };

/** Página pública aberta pelo link de convite: cadastro + envio do documento → solicitação pendente. */
export const PaginaConvite = ({ codigo }: { codigo: string }) => {
    const convite = useApi(() => api<InfoConvite>("GET", `/convites/${encodeURIComponent(codigo)}`), [codigo]);
    const [dados, setDados] = useState(DADOS_VAZIOS);
    const [documento, setDocumento] = useState<File | null>(null);
    const [aceite, setAceite] = useState(false);
    const [erros, setErros] = useState<Record<string, string>>({});
    const [erroGeral, setErroGeral] = useState<string | null>(null);
    const [enviando, setEnviando] = useState(false);
    const [protocolo, setProtocolo] = useState<string | null>(null);

    const enviar = async (e: FormEvent) => {
        e.preventDefault();
        setEnviando(true);
        setErroGeral(null);
        setErros({});
        try {
            const r = await api<{ protocolo: string }>("POST", `/convites/${encodeURIComponent(codigo)}/cadastro`, montarFormulario(dados, documento, { aceitePrivacidade: aceite ? "true" : "" }));
            setProtocolo(r.protocolo);
            window.scrollTo({ top: 0 });
        } catch (err) {
            if (err instanceof ErroApi) {
                setErros(err.campos);
                setErroGeral(err.message);
            } else setErroGeral("Não foi possível enviar. Tente de novo.");
            window.scrollTo({ top: 0, behavior: "smooth" });
        } finally {
            setEnviando(false);
        }
    };

    const ehConsultor = convite.dados?.tipo === "consultor";
    const ehGeral = !!convite.dados?.linkGeral;

    return (
        <div className="elev-publica">
            <img className="elev-publica-logo" src="/brand/elev-logo.png" alt="ELEV Investing" width={170} height={64} />
            <main className="elev-publica-card">
                {convite.carregando && !convite.dados && <p className="elev-muted">Conferindo o convite…</p>}
                {convite.erro && (
                    <>
                        <h1>Convite indisponível</h1>
                        <Message severity="warn" text={convite.erro} />
                    </>
                )}
                {convite.dados && protocolo && (
                    <div className="elev-sucesso" role="status">
                        <span className="elev-login-icone" aria-hidden="true">
                            <i className="pi pi-check" />
                        </span>
                        <h1>Cadastro enviado</h1>
                        <p>
                            Recebemos seus dados. A equipe da ELEV vai analisar e, quando aprovar, você recebe o link para criar sua senha.
                        </p>
                        <p className="elev-muted elev-letra-miuda">
                            Se você já tem conta ou já enviou um cadastro com este CPF ou e-mail, não precisa enviar de novo: use “Entrar” ou {ehGeral ? "fale com a ELEV" : "fale com quem te convidou"}.
                        </p>
                        <p className="elev-muted">
                            Protocolo <strong>{protocolo}</strong>
                        </p>
                    </div>
                )}
                {convite.dados && !protocolo && (
                    <form onSubmit={enviar} noValidate aria-labelledby="convite-titulo">
                        <p className="elev-eyebrow">{ehGeral ? (ehConsultor ? "Cadastro de consultor" : "Cadastro de investidor") : ehConsultor ? "Convite para consultor" : "Indicação de investidor"}</p>
                        <h1 id="convite-titulo">{ehConsultor ? "Seja consultor ELEV" : "Abra sua conta de investidor"}</h1>
                        {ehGeral ? (
                            <p className="elev-muted">Preencha seus dados e envie um documento com foto. O cadastro passa por análise da equipe da ELEV antes de ser ativado.</p>
                        ) : (
                            <p className="elev-muted">
                                {ehConsultor ? "Você foi convidado(a) por " : "Você foi indicado(a) por "}
                                <strong className="elev-destaque">{convite.dados.convidadoPor}</strong>. Preencha seus dados e envie um documento com foto. O cadastro passa
                                por análise antes de ser ativado.
                            </p>
                        )}
                        {erroGeral && <Message severity="error" text={erroGeral} className="elev-msg-bloco" />}
                        <FormDadosPessoais valores={dados} onChange={setDados} erros={erros} documento={documento} onDocumento={setDocumento} prefixo="convite" />
                        <div className="elev-aceite">
                            <Checkbox
                                inputId="convite-aceite"
                                checked={aceite}
                                onChange={(e) => setAceite(!!e.checked)}
                                invalid={!!erros.aceitePrivacidade}
                                pt={{ input: erros.aceitePrivacidade ? { "aria-invalid": true, "aria-describedby": "convite-aceite-erro" } : {} } as object}
                            />
                            <label htmlFor="convite-aceite">
                                Li o{" "}
                                <a href="/privacidade" target="_blank" rel="noopener" className="elev-login-link">
                                    aviso de privacidade
                                </a>{" "}
                                e autorizo o tratamento dos meus dados e do documento para a análise do cadastro.
                            </label>
                        </div>
                        {erros.aceitePrivacidade && (
                            <small id="convite-aceite-erro" className="elev-erro-campo">
                                {erros.aceitePrivacidade}
                            </small>
                        )}
                        <Button type="submit" label="Enviar cadastro" icon="pi pi-send" iconPos="right" loading={enviando} className="elev-btn-light elev-btn-largo" />
                        <p className="elev-muted elev-letra-miuda">
                            Seus dados e o documento ficam visíveis só para a administração da ELEV. Ambiente de simulação: nenhuma captação, pagamento ou saque real.
                        </p>
                    </form>
                )}
            </main>
        </div>
    );
};
