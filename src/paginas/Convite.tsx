import { type FormEvent, useState } from "react";
import { Button } from "primereact/button";
import { Checkbox } from "primereact/checkbox";
import { InputText } from "primereact/inputtext";
import { Message } from "primereact/message";
import { api, ErroApi } from "../api/cliente";
import type { Sonho } from "../api/tipos";
import { useApi } from "../api/useApi";
import { CamposSonho } from "../components/CamposSonho";
import { DADOS_VAZIOS, FormDadosPessoais, montarFormulario } from "../components/FormDadosPessoais";
import { MolduraAcesso } from "../components/PainelAcesso";

type InfoConvite = { linkGeral: boolean; convidadoPor: string };

/** Página pública aberta pelo link de convite: cadastro + envio do documento → solicitação pendente. */
export const PaginaConvite = ({ codigo }: { codigo: string }) => {
    const convite = useApi(() => api<InfoConvite>("GET", `/convites/${encodeURIComponent(codigo)}`), [codigo]);
    const [dados, setDados] = useState(DADOS_VAZIOS);
    const [documento, setDocumento] = useState<File | null>(null);
    const [aceite, setAceite] = useState(false);
    const [quemIndicou, setQuemIndicou] = useState("");
    const [sonho, setSonho] = useState<Sonho | null>(null);
    const [valorSonho, setValorSonho] = useState<number | null>(null);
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
            const r = await api<{ protocolo: string }>(
                "POST",
                `/convites/${encodeURIComponent(codigo)}/cadastro`,
                montarFormulario(dados, documento, {
                    aceitePrivacidade: aceite ? "true" : "",
                    ...(convite.dados?.linkGeral ? { quemIndicou } : {}),
                    ...(sonho ? { sonho, sonhoValorCentavos: valorSonho ? String(Math.round(valorSonho * 100)) : "" } : {}),
                }),
            );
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

    const ehGeral = !!convite.dados?.linkGeral;

    return (
        <MolduraAcesso largo>
            <div className="elev-publica-card">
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
                            Recebemos seus dados. A equipe da ELEV vai analisar e, quando aprovar, você recebe no seu e-mail o login e uma senha provisória.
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
                        <p className="elev-acesso-selo">{ehGeral ? "Cadastro na ELEV" : `Você foi indicado(a) por ${convite.dados.convidadoPor}`}</p>
                        <h1 id="convite-titulo">Crie sua conta ELEV</h1>
                        <p className="elev-muted">
                            Leva poucos minutos. Seu cadastro passa por uma análise antes de ser liberado. Com a conta, você investe e também
                            ganha o seu link para indicar outras pessoas.
                        </p>
                        {erroGeral && <Message severity="error" text={erroGeral} className="elev-msg-bloco" />}
                        <FormDadosPessoais valores={dados} onChange={setDados} erros={erros} documento={documento} onDocumento={setDocumento} prefixo="convite" />
                        {ehGeral && (
                            <div className="elev-field elev-quem-indicou">
                                <label htmlFor="convite-quem-indicou">Quem te indicou? (opcional)</label>
                                <InputText
                                    id="convite-quem-indicou"
                                    value={quemIndicou}
                                    maxLength={120}
                                    onChange={(e) => setQuemIndicou(e.target.value)}
                                    invalid={!!erros.quemIndicou}
                                    aria-describedby={erros.quemIndicou ? "convite-quem-indicou-ajuda convite-quem-indicou-erro" : "convite-quem-indicou-ajuda"}
                                    {...(erros.quemIndicou ? { "aria-invalid": true } : {})}
                                />
                                <small id="convite-quem-indicou-ajuda" className="elev-muted">
                                    Nome ou e-mail de quem te passou o link. Se ninguém indicou, deixe em branco.
                                </small>
                                {erros.quemIndicou && (
                                    <small id="convite-quem-indicou-erro" className="elev-erro-campo">
                                        {erros.quemIndicou}
                                    </small>
                                )}
                            </div>
                        )}
                        <div className="elev-sonho-cadastro">
                            <CamposSonho
                                opcional
                                prefixo="convite-sonho"
                                sonho={sonho}
                                valor={valorSonho}
                                onSonho={setSonho}
                                onValor={setValorSonho}
                                erro={erros.sonhoValorCentavos ?? erros.sonho}
                            />
                        </div>
                        <div className="elev-aceite">
                            <Checkbox
                                inputId="convite-aceite"
                                checked={aceite}
                                onChange={(e) => setAceite(!!e.checked)}
                                invalid={!!erros.aceitePrivacidade}
                                pt={{ input: erros.aceitePrivacidade ? { "aria-invalid": true, "aria-describedby": "convite-aceite-erro" } : {} } as object}
                            />
                            <label htmlFor="convite-aceite">
                                Li e concordo com o{" "}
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
                        <Button type="submit" label="Enviar cadastro" loading={enviando} className="elev-btn-light elev-btn-largo" />
                        <p className="elev-muted elev-letra-miuda">
                            Seus dados e o documento ficam visíveis só para a administração da ELEV. ELEV Invest - Rendimento pré fixado de 3% ao mês, com contrato por 12 meses. Liquidez imediata dentro das regras do contrato.
                        </p>
                    </form>
                )}
            </div>
        </MolduraAcesso>
    );
};
