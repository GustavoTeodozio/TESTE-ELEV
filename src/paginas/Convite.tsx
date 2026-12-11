import { type FormEvent, useState } from "react";
import { Button } from "primereact/button";
import { Checkbox } from "primereact/checkbox";
import { Message } from "primereact/message";
import { api, ErroApi } from "../api/cliente";
import { useApi } from "../api/useApi";
import { DADOS_VAZIOS, FormDadosPessoais, montarFormulario } from "../components/FormDadosPessoais";
import { MolduraAcesso } from "../components/PainelAcesso";

type InfoConvite = { tipo: "consultor" | "investidor"; linkGeral: boolean; convidadoPor: string };
type Escolha = "usuario" | "consultor";

const OPCOES: { label: string; value: Escolha; descricao: string }[] = [
    { label: "Quero investir", value: "usuario", descricao: "Aplicar e acompanhar meu rendimento mensal." },
    { label: "Quero ser consultor", value: "consultor", descricao: "Indicar pessoas e ganhar sobre o rendimento delas." },
];

/** Página pública aberta pelo link de convite: cadastro + envio do documento → solicitação pendente. */
export const PaginaConvite = ({ codigo }: { codigo: string }) => {
    const convite = useApi(() => api<InfoConvite>("GET", `/convites/${encodeURIComponent(codigo)}`), [codigo]);
    const [dados, setDados] = useState(DADOS_VAZIOS);
    const [documento, setDocumento] = useState<File | null>(null);
    const [aceite, setAceite] = useState(false);
    // link único: a pessoa escolhe se quer investir ou ser consultor; o vínculo vem do link
    const [escolha, setEscolha] = useState<Escolha | null>(null);
    const [erros, setErros] = useState<Record<string, string>>({});
    const [erroGeral, setErroGeral] = useState<string | null>(null);
    const [enviando, setEnviando] = useState(false);
    const [protocolo, setProtocolo] = useState<string | null>(null);

    const enviar = async (e: FormEvent) => {
        e.preventDefault();
        setEnviando(true);
        setErroGeral(null);
        setErros({});
        if (!escolha) {
            setErros({ perfilDesejado: "Escolha se você quer investir ou ser consultor." });
            setErroGeral("Escolha se você quer investir ou ser consultor.");
            setEnviando(false);
            document.getElementById("convite-escolha")?.scrollIntoView({ behavior: "smooth", block: "center" });
            return;
        }
        try {
            const r = await api<{ protocolo: string }>(
                "POST",
                `/convites/${encodeURIComponent(codigo)}/cadastro`,
                montarFormulario(dados, documento, { aceitePrivacidade: aceite ? "true" : "", perfilDesejado: escolha }),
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

    const ehConsultor = escolha === "consultor";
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
                        <p className="elev-acesso-selo">{ehGeral ? "Cadastro na ELEV" : `Você foi indicado(a) por ${convite.dados.convidadoPor}`}</p>
                        <h1 id="convite-titulo">Crie sua conta ELEV</h1>
                        <p className="elev-muted">Leva poucos minutos. Seu cadastro passa por uma análise antes de ser liberado.</p>
                        {erroGeral && <Message severity="error" text={erroGeral} className="elev-msg-bloco" />}
                        <div className="elev-field" id="convite-escolha">
                            <fieldset
                                className={`elev-escolha${erros.perfilDesejado ? " is-invalida" : ""}`}
                                aria-describedby={erros.perfilDesejado ? "convite-escolha-erro" : undefined}
                            >
                                <legend>Como você quer participar?</legend>
                                {OPCOES.map((o) => (
                                    <label key={o.value} className={`elev-escolha-opcao${escolha === o.value ? " is-marcada" : ""}`}>
                                        <input
                                            type="radio"
                                            name="convite-perfil"
                                            value={o.value}
                                            checked={escolha === o.value}
                                            onChange={() => {
                                                setEscolha(o.value);
                                                setErros((er) => ({ ...er, perfilDesejado: "" }));
                                            }}
                                        />
                                        <span className="elev-escolha-ponto" aria-hidden="true" />
                                        <span>
                                            <strong>{o.label}</strong>
                                            {o.descricao}
                                        </span>
                                    </label>
                                ))}
                            </fieldset>
                            {erros.perfilDesejado && (
                                <small id="convite-escolha-erro" className="elev-erro-campo">
                                    {erros.perfilDesejado}
                                </small>
                            )}
                            {escolha && !ehGeral && (
                                <small className="elev-muted">
                                    {ehConsultor
                                        ? `Aprovado(a), você entra na rede de ${convite.dados.convidadoPor}.`
                                        : `Aprovado(a), ${convite.dados.convidadoPor} será seu consultor.`}
                                </small>
                            )}
                        </div>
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
                            Seus dados e o documento ficam visíveis só para a administração da ELEV. Ambiente de simulação: nenhuma captação, pagamento ou saque real.
                        </p>
                    </form>
                )}
            </div>
        </MolduraAcesso>
    );
};
