import { type FormEvent, useEffect, useState } from "react";
import { Avatar } from "primereact/avatar";
import { Button } from "primereact/button";
import { Checkbox } from "primereact/checkbox";
import { Dialog } from "primereact/dialog";
import { Dropdown } from "primereact/dropdown";
import { InputText } from "primereact/inputtext";
import { Message } from "primereact/message";
import { Password } from "primereact/password";
import { Skeleton } from "primereact/skeleton";
import { api, dataBr, ErroApi } from "../api/cliente";
import { type MinhaConta, NOME_PERFIL, type Notificacoes, type PerfilConta, type PixConta } from "../api/tipos";
import { useApi } from "../api/useApi";
import { mascararCep, UFS } from "../components/FormDadosPessoais";
import { baixarArquivo } from "../pdf";

/*
 * Configurações (todos os perfis, tela 13): perfil, segurança, recebimento, notificações e privacidade.
 * Nome, CPF e nascimento vêm do documento do cadastro e não se editam aqui.
 */

const SECOES = [
    { id: "perfil", rotulo: "Perfil" },
    { id: "seguranca", rotulo: "Segurança" },
    { id: "recebimento", rotulo: "Recebimento" },
    { id: "notificacoes", rotulo: "Notificações" },
    { id: "privacidade", rotulo: "Privacidade e conta" },
] as const;

const iniciais = (nome: string) =>
    nome
        .split(/\s+/)
        .filter(Boolean)
        .map((p) => p[0])
        .slice(0, 2)
        .join("")
        .toUpperCase();
const mascararCelular = (v: string) => {
    const d = v.replace(/\D/g, "").slice(0, 11);
    if (d.length <= 2) return d ? `(${d}` : "";
    if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
    const meio = d.length === 11 ? 7 : 6;
    return `(${d.slice(0, 2)}) ${d.slice(2, meio)}-${d.slice(meio)}`;
};
const quando = (iso: string) => {
    const min = Math.round((Date.now() - Date.parse(iso)) / 60_000);
    if (min < 10) return "agora";
    if (min < 60) return `há ${min} min`;
    const h = Math.round(min / 60);
    if (h < 24) return `há ${h} h`;
    const d = Math.round(h / 24);
    return d === 1 ? "ontem" : `há ${d} dias`;
};
const erroDe = (e: unknown, padrao = "Não foi possível salvar.") => (e instanceof ErroApi ? e : new ErroApi(0, "erro", padrao));

/** Uma linha de "rótulo + campo + erro" com os atributos de acessibilidade ligados. */
const Campo = ({ id, rotulo, erro, fixo, children }: { id: string; rotulo: string; erro?: string; fixo?: boolean; children: React.ReactNode }) => (
    <div className="elev-field">
        <label htmlFor={id}>
            {rotulo}
            {fixo && <span className="elev-campo-fixo-nota"> · não editável</span>}
        </label>
        {children}
        {erro && (
            <small id={`${id}-erro`} className="elev-erro-campo">
                {erro}
            </small>
        )}
    </div>
);
/** Interruptor liga/desliga: botão com papel "switch" (o InputSwitch do PrimeReact aninha dois controles). */
const Interruptor = ({ ligado, onMudar, rotulo, descricao, desativado }: { ligado: boolean; onMudar?: (v: boolean) => void; rotulo: string; descricao?: string; desativado?: boolean }) => (
    <button
        type="button"
        role="switch"
        aria-checked={ligado}
        aria-labelledby={rotulo}
        aria-describedby={descricao}
        disabled={desativado}
        className={`elev-interruptor${ligado ? " is-ligado" : ""}`}
        onClick={() => onMudar?.(!ligado)}
    >
        <span className="elev-interruptor-trilho" aria-hidden="true">
            <span className="elev-interruptor-bola" />
        </span>
    </button>
);
const a11y = (id: string, erro?: string) => (erro ? { "aria-invalid": true as const, "aria-describedby": `${id}-erro` } : {});

export const Configuracoes = () => {
    const conta = useApi(() => api<MinhaConta>("GET", "/conta"));
    const [secao, setSecao] = useState<string>("perfil");

    // vindo do sino (/configuracoes#notificacoes): rola até a seção
    useEffect(() => {
        if (!conta.dados) return;
        const irParaHash = () => {
            const alvo = location.hash.slice(1);
            if (!SECOES.some((s) => s.id === alvo)) return;
            setSecao(alvo);
            document.getElementById(`cfg-${alvo}`)?.scrollIntoView({ block: "start" });
        };
        irParaHash();
        window.addEventListener("elev:navegou", irParaHash);
        return () => window.removeEventListener("elev:navegou", irParaHash);
    }, [conta.dados]);

    if (conta.erro) return <Message severity="error" text={conta.erro} />;
    if (!conta.dados) return <Skeleton height="520px" />;
    const d = conta.dados;

    const ir = (id: string) => {
        setSecao(id);
        const alvo = document.getElementById(`cfg-${id}`);
        alvo?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
        alvo?.focus({ preventScroll: true });
    };

    return (
        <div className="elev-config">
            <nav className="elev-card elev-config-nav" aria-label="Seções das configurações">
                <ul>
                    {SECOES.map((s) => (
                        <li key={s.id}>
                            <button type="button" className={`elev-config-nav-item${secao === s.id ? " is-ativa" : ""}`} aria-current={secao === s.id ? "true" : undefined} onClick={() => ir(s.id)}>
                                {s.rotulo}
                            </button>
                        </li>
                    ))}
                </ul>
            </nav>
            <div className="elev-config-secoes">
                <SecaoPerfil perfil={d.perfil} onSalvo={conta.recarregar} />
                <SecaoSeguranca aparelhos={d.aparelhos} onMudou={conta.recarregar} />
                <SecaoRecebimento pix={d.pix} nome={d.perfil.nome} onMudou={conta.recarregar} />
                <SecaoNotificacoes inicial={d.notificacoes} />
                <SecaoPrivacidade conta={d} onMudou={conta.recarregar} />
            </div>
        </div>
    );
};

const Secao = ({ id, titulo, sub, children }: { id: string; titulo: string; sub: string; children: React.ReactNode }) => (
    <section className="elev-card elev-config-secao" id={`cfg-${id}`} aria-labelledby={`cfg-${id}-titulo`} tabIndex={-1}>
        <div className="elev-card-head elev-config-head">
            <h2 className="elev-card-title" id={`cfg-${id}-titulo`}>
                {titulo}
            </h2>
            <p className="elev-muted elev-card-sub">{sub}</p>
        </div>
        {children}
    </section>
);

// ---------- Perfil ----------

type Editaveis = { email: string; celular: string; cep: string; logradouro: string; numero: string; complemento: string; bairro: string; cidade: string; uf: string };
const editaveisDe = (p: PerfilConta): Editaveis => ({
    email: p.email,
    celular: p.celular ? mascararCelular(p.celular) : "",
    cep: p.cep ? mascararCep(p.cep) : "",
    logradouro: p.logradouro ?? "",
    numero: p.numero ?? "",
    complemento: p.complemento ?? "",
    bairro: p.bairro ?? "",
    cidade: p.cidade ?? "",
    uf: p.uf ?? "",
});

const SecaoPerfil = ({ perfil, onSalvo }: { perfil: PerfilConta; onSalvo: () => Promise<void> }) => {
    const [v, setV] = useState(() => editaveisDe(perfil));
    const [erros, setErros] = useState<Record<string, string>>({});
    const [status, setStatus] = useState<{ ok: boolean; texto: string } | null>(null);
    const [enviando, setEnviando] = useState(false);
    const muda = (campo: keyof Editaveis) => (valor: string) => setV((x) => ({ ...x, [campo]: valor }));

    const salvar = async (e: FormEvent) => {
        e.preventDefault();
        setEnviando(true);
        setStatus(null);
        try {
            await api("PATCH", "/conta/perfil", v);
            setErros({});
            setStatus({ ok: true, texto: "Alterações salvas." });
            await onSalvo();
        } catch (err) {
            const x = erroDe(err);
            setErros(x.campos);
            setStatus({ ok: false, texto: x.message });
            const primeiro = Object.keys(x.campos)[0];
            if (primeiro) document.getElementById(`cfg-${primeiro}`)?.focus();
        } finally {
            setEnviando(false);
        }
    };
    const texto = (campo: keyof Editaveis, rotulo: string, extra: Record<string, unknown> = {}) => (
        <Campo id={`cfg-${campo}`} rotulo={rotulo} erro={erros[campo]}>
            <InputText id={`cfg-${campo}`} value={v[campo]} onChange={(e) => muda(campo)(e.target.value)} invalid={!!erros[campo]} {...a11y(`cfg-${campo}`, erros[campo])} {...extra} />
        </Campo>
    );

    return (
        <Secao id="perfil" titulo="Perfil" sub="Seus dados de cadastro.">
            <div className="elev-config-quem">
                <Avatar label={iniciais(perfil.nome)} shape="circle" size="xlarge" className="elev-config-avatar" aria-hidden="true" />
                <div>
                    <strong>{perfil.nome}</strong>
                    <span className="elev-muted">{NOME_PERFIL[perfil.perfil]}</span>
                </div>
            </div>
            <form className="elev-config-grade" onSubmit={salvar} noValidate>
                <Campo id="cfg-nome" rotulo="Nome completo" fixo>
                    <InputText id="cfg-nome" value={perfil.nome} readOnly className="elev-campo-fixo" />
                </Campo>
                <Campo id="cfg-cpf" rotulo="CPF" fixo>
                    <InputText id="cfg-cpf" value={perfil.cpf ?? "—"} readOnly className="elev-campo-fixo" />
                </Campo>
                {texto("email", "E-mail", { type: "email", autoComplete: "email" })}
                {texto("celular", "Celular (WhatsApp)", { inputMode: "tel", autoComplete: "tel-national", placeholder: "(11) 98888-7777", onChange: (e: React.ChangeEvent<HTMLInputElement>) => muda("celular")(mascararCelular(e.target.value)) })}
                <Campo id="cfg-nascimento" rotulo="Data de nascimento" fixo>
                    <InputText id="cfg-nascimento" value={perfil.dataNascimento ? dataBr(perfil.dataNascimento) : "—"} readOnly className="elev-campo-fixo" />
                </Campo>
                {texto("cep", "CEP", { inputMode: "numeric", autoComplete: "postal-code", onChange: (e: React.ChangeEvent<HTMLInputElement>) => muda("cep")(mascararCep(e.target.value)) })}
                {texto("logradouro", "Endereço", { autoComplete: "address-line1" })}
                {texto("numero", "Número")}
                {texto("complemento", "Complemento (opcional)", { autoComplete: "address-line2" })}
                {texto("bairro", "Bairro")}
                {texto("cidade", "Cidade", { autoComplete: "address-level2" })}
                <Campo id="cfg-uf" rotulo="UF" erro={erros.uf}>
                    <Dropdown
                        inputId="cfg-uf"
                        value={v.uf || null}
                        options={UFS}
                        onChange={(e) => muda("uf")(e.value)}
                        placeholder="Selecione"
                        filter
                        invalid={!!erros.uf}
                        pt={{ input: a11y("cfg-uf", erros.uf), select: { "aria-hidden": true }, trigger: { "aria-hidden": true } } as object}
                    />
                </Campo>
                <p className="elev-muted elev-letra-miuda elev-config-largo">Nome, CPF e data de nascimento vêm do documento enviado no cadastro. Para corrigir, fale com o suporte.</p>
                {status && (
                    <p role="status" className={`elev-config-largo ${status.ok ? "elev-aporte-feito" : "elev-erro-campo"}`}>
                        {status.texto}
                    </p>
                )}
                <div className="elev-config-largo">
                    <Button type="submit" label="Salvar alterações" loading={enviando} className="elev-btn-neon" />
                </div>
            </form>
        </Secao>
    );
};

// ---------- Segurança ----------

const SecaoSeguranca = ({ aparelhos, onMudou }: { aparelhos: MinhaConta["aparelhos"]; onMudou: () => Promise<void> }) => {
    const [s, setS] = useState({ senhaAtual: "", novaSenha: "", confirmar: "" });
    const [erros, setErros] = useState<Record<string, string>>({});
    const [status, setStatus] = useState<{ ok: boolean; texto: string } | null>(null);
    const [enviando, setEnviando] = useState(false);
    const [saindo, setSaindo] = useState<string | null>(null);

    const trocar = async (e: FormEvent) => {
        e.preventDefault();
        setStatus(null);
        const local: Record<string, string> = {};
        if (!s.senhaAtual) local.senhaAtual = "Informe a senha atual.";
        if (!s.novaSenha) local.novaSenha = "Informe a nova senha.";
        if (s.novaSenha && s.confirmar !== s.novaSenha) local.confirmar = "As senhas não são iguais.";
        if (Object.keys(local).length) {
            setErros(local);
            document.getElementById(`cfg-${Object.keys(local)[0]}`)?.focus();
            return;
        }
        setEnviando(true);
        try {
            const r = await api<{ aparelhosDesconectados: number }>("POST", "/conta/senha", { senhaAtual: s.senhaAtual, novaSenha: s.novaSenha });
            setErros({});
            setS({ senhaAtual: "", novaSenha: "", confirmar: "" });
            setStatus({ ok: true, texto: r.aparelhosDesconectados ? `Senha alterada. ${r.aparelhosDesconectados} outro(s) aparelho(s) saiu(saíram) da conta.` : "Senha alterada." });
            await onMudou();
        } catch (err) {
            const x = erroDe(err);
            setErros(x.campos);
            setStatus({ ok: false, texto: x.message });
            const primeiro = Object.keys(x.campos)[0];
            if (primeiro) document.getElementById(`cfg-${primeiro}`)?.focus();
        } finally {
            setEnviando(false);
        }
    };
    const desconectar = async (id: string) => {
        setSaindo(id);
        try {
            await api("POST", `/conta/aparelhos/${id}/desconectar`);
            await onMudou();
        } finally {
            setSaindo(null);
        }
    };
    const senha = (campo: "senhaAtual" | "novaSenha" | "confirmar", rotulo: string, autoComplete: string) => (
        <Campo id={`cfg-${campo}`} rotulo={rotulo} erro={erros[campo]}>
            <Password
                inputId={`cfg-${campo}`}
                value={s[campo]}
                onChange={(e) => setS((x) => ({ ...x, [campo]: e.target.value }))}
                feedback={false}
                toggleMask
                invalid={!!erros[campo]}
                autoComplete={autoComplete}
                className="elev-config-senha"
                {...a11y(`cfg-${campo}`, erros[campo])}
            />
        </Campo>
    );

    return (
        <Secao id="seguranca" titulo="Segurança" sub="Senha, verificação e aparelhos conectados.">
            <form className="elev-config-grade" onSubmit={trocar} noValidate>
                {senha("senhaAtual", "Senha atual", "current-password")}
                {senha("novaSenha", "Nova senha", "new-password")}
                {senha("confirmar", "Confirmar nova senha", "new-password")}
                <p className="elev-muted elev-letra-miuda elev-config-largo">Mínimo de 8 caracteres, com letra e número. Os outros aparelhos saem da conta; este continua conectado.</p>
                {status && (
                    <p role="status" className={`elev-config-largo ${status.ok ? "elev-aporte-feito" : "elev-erro-campo"}`}>
                        {status.texto}
                    </p>
                )}
                <div className="elev-config-largo">
                    <Button type="submit" label="Alterar senha" loading={enviando} className="elev-btn-neon" />
                </div>
            </form>

            <div className="elev-config-linha">
                <div>
                    <strong id="cfg-2fa-rotulo">Verificação em duas etapas</strong>
                    <span className="elev-muted">Pedir um código no celular ao entrar em um aparelho novo</span>
                </div>
                <span className="elev-config-controle">
                    <span className="elev-pilula is-ouro">Em breve</span>
                    <Interruptor ligado={false} desativado rotulo="cfg-2fa-rotulo" />
                </span>
            </div>

            <h3 className="elev-config-subtitulo" id="cfg-aparelhos">
                Aparelhos conectados
            </h3>
            <ul className="elev-config-aparelhos" aria-labelledby="cfg-aparelhos">
                {aparelhos.map((a) => (
                    <li key={a.id} className="elev-config-linha">
                        <div>
                            <strong>
                                {a.aparelho}
                                {a.atual && <span className="elev-config-este"> · este aparelho</span>}
                            </strong>
                            <span className="elev-muted">
                                Entrou em {dataBr(a.entrouEm)} · {a.atual ? "agora" : quando(a.ultimoUsoEm)}
                            </span>
                        </div>
                        {!a.atual && <Button label="Desconectar" outlined size="small" className="elev-btn-acao" loading={saindo === a.id} aria-label={`Desconectar ${a.aparelho}, último uso ${quando(a.ultimoUsoEm)}`} onClick={() => void desconectar(a.id)} />}
                    </li>
                ))}
            </ul>
        </Secao>
    );
};

// ---------- Recebimento ----------

const NOME_CHAVE = { cpf: "CPF", email: "e-mail" } as const;

const SecaoRecebimento = ({ pix, nome, onMudou }: { pix: PixConta; nome: string; onMudou: () => Promise<void> }) => {
    const atual = pix.chaves.find((c) => c.tipo === pix.preferida)!;
    const outra = pix.chaves.find((c) => c.tipo !== pix.preferida);
    const [trocando, setTrocando] = useState(false);
    const [feito, setFeito] = useState<string | null>(null);
    return (
        <Secao id="recebimento" titulo="Recebimento" sub="Para onde vão seus saques e rendimentos.">
            <div className="elev-config-pix">
                <div>
                    <strong>Pix · chave {NOME_CHAVE[atual.tipo]}</strong>
                    <span className="elev-muted">
                        {atual.mascara} · em nome de {nome}
                    </span>
                </div>
                {outra && <Button label="Trocar chave Pix" outlined className="elev-btn-ouro elev-btn-acao" onClick={() => setTrocando(true)} />}
            </div>
            {feito && (
                <p role="status" className="elev-aporte-feito">
                    {feito}
                </p>
            )}
            <p className="elev-muted elev-letra-miuda">Por segurança, os saques só vão para chaves no seu nome (o seu CPF ou o e-mail da conta). Trocar a chave pede a sua senha.</p>
            {trocando && outra && (
                <TrocarChave
                    para={outra}
                    onFechar={() => setTrocando(false)}
                    onTrocou={async () => {
                        setTrocando(false);
                        setFeito(`Pronto: os próximos saques vão para a chave ${NOME_CHAVE[outra.tipo]}.`);
                        await onMudou();
                    }}
                />
            )}
        </Secao>
    );
};

const TrocarChave = ({ para, onFechar, onTrocou }: { para: PixConta["chaves"][number]; onFechar: () => void; onTrocou: () => Promise<void> }) => {
    const [senha, setSenha] = useState("");
    const [erro, setErro] = useState<string | null>(null);
    const [enviando, setEnviando] = useState(false);
    const enviar = async (e: FormEvent) => {
        e.preventDefault();
        if (!senha) return setErro("Confirme com a sua senha.");
        setEnviando(true);
        try {
            await api("PATCH", "/conta/pix", { chave: para.tipo, senha });
            await onTrocou();
        } catch (err) {
            const x = erroDe(err);
            setErro(x.campos.senha ?? x.campos.chave ?? x.message);
        } finally {
            setEnviando(false);
        }
    };
    return (
        <Dialog visible onHide={onFechar} header="Trocar chave Pix" className="elev-dialog" style={{ width: "min(460px, 94vw)" }}>
            <form onSubmit={enviar} noValidate>
                <p className="elev-muted" style={{ marginTop: 0 }}>
                    Os próximos saques vão para a chave {NOME_CHAVE[para.tipo]} <strong>{para.mascara}</strong>, também no seu nome.
                </p>
                <Campo id="cfg-pix-senha" rotulo="Sua senha" erro={erro ?? undefined}>
                    <Password inputId="cfg-pix-senha" value={senha} onChange={(e) => setSenha(e.target.value)} feedback={false} toggleMask invalid={!!erro} autoComplete="current-password" autoFocus className="elev-config-senha" {...a11y("cfg-pix-senha", erro ?? undefined)} />
                </Campo>
                <div className="elev-botoes">
                    <Button type="button" label="Voltar" text onClick={onFechar} />
                    <Button type="submit" label="Trocar chave" loading={enviando} className="elev-btn-neon" />
                </div>
            </form>
        </Dialog>
    );
};

// ---------- Notificações ----------

const ITENS_NOTIFICACAO: { chave: keyof Notificacoes; titulo: string; texto: string }[] = [
    { chave: "creditoRendimento", titulo: "Crédito de rendimento", texto: "Quando o rendimento do mês cair na sua conta" },
    { chave: "saquePago", titulo: "Saque pago", texto: "Quando um saque for aprovado e pago" },
    { chave: "vencimentoContrato", titulo: "Vencimento de contrato", texto: "30 dias antes de um contrato vencer" },
    { chave: "novoIndicado", titulo: "Novo indicado na sua rede", texto: "Quando alguém se cadastrar pelo seu link" },
    { chave: "novidades", titulo: "Novidades da ELEV", texto: "Novos lotes, comunicados e prêmios" },
];

const SecaoNotificacoes = ({ inicial }: { inicial: Notificacoes }) => {
    const [n, setN] = useState(inicial);
    const [status, setStatus] = useState<{ ok: boolean; texto: string } | null>(null);
    const mudar = async (chave: keyof Notificacoes, valor: boolean) => {
        const antes = n;
        const novo = { ...n, [chave]: valor };
        setN(novo);
        try {
            setN(await api<Notificacoes>("PATCH", "/conta/notificacoes", novo));
            setStatus({ ok: true, texto: "Preferências salvas." });
        } catch (err) {
            setN(antes);
            setStatus({ ok: false, texto: erroDe(err).message });
        }
    };
    return (
        <Secao id="notificacoes" titulo="Notificações" sub="Escolha o que você quer receber.">
            <ul className="elev-config-lista">
                {ITENS_NOTIFICACAO.map((i) => (
                    <li key={i.chave} className="elev-config-linha">
                        <div>
                            <strong id={`cfg-n-${i.chave}`}>{i.titulo}</strong>
                            <span className="elev-muted" id={`cfg-n-${i.chave}-texto`}>
                                {i.texto}
                            </span>
                        </div>
                        <Interruptor ligado={n[i.chave]} onMudar={(v) => void mudar(i.chave, v)} rotulo={`cfg-n-${i.chave}`} descricao={`cfg-n-${i.chave}-texto`} />
                    </li>
                ))}
            </ul>
            <fieldset className="elev-config-canais">
                <legend className="p-hidden-accessible">Por onde receber</legend>
                {(["porEmail", "porWhatsapp"] as const).map((c) => (
                    <label key={c} className="elev-config-canal" htmlFor={`cfg-${c}`}>
                        <Checkbox inputId={`cfg-${c}`} checked={n[c]} onChange={(e) => void mudar(c, !!e.checked)} />
                        {c === "porEmail" ? "Por e-mail" : "Por WhatsApp"}
                    </label>
                ))}
            </fieldset>
            <p className="elev-muted elev-letra-miuda">Ambiente de simulação: as preferências ficam salvas, mas nenhuma mensagem é enviada ainda.</p>
            {status && (
                <p role="status" className={status.ok ? "elev-aporte-feito" : "elev-erro-campo"}>
                    {status.texto}
                </p>
            )}
        </Secao>
    );
};

// ---------- Privacidade e conta ----------

const SecaoPrivacidade = ({ conta, onMudou }: { conta: MinhaConta; onMudou: () => Promise<void> }) => {
    const [baixando, setBaixando] = useState(false);
    const [confirmar, setConfirmar] = useState<"encerramento" | "revogacao" | null>(null);
    const [status, setStatus] = useState<{ ok: boolean; texto: string } | null>(null);
    const admin = conta.perfil.perfil === "admin";
    const pendente = (tipo: "encerramento" | "revogacao") => conta.pedidosPendentes.find((p) => p.tipo === tipo);

    const baixar = async () => {
        setBaixando(true);
        try {
            const dados = await api<unknown>("GET", "/conta/dados");
            baixarArquivo(`meus-dados-elev-${new Date().toISOString().slice(0, 10)}.json`, new Blob([JSON.stringify(dados, null, 2)], { type: "application/json" }));
            setStatus({ ok: true, texto: "Cópia dos seus dados baixada." });
        } catch (err) {
            setStatus({ ok: false, texto: erroDe(err, "Não foi possível gerar a cópia.").message });
        } finally {
            setBaixando(false);
        }
    };

    return (
        <Secao id="privacidade" titulo="Privacidade e conta" sub="Seus dados e o que fazer com eles.">
            <div className="elev-config-botoes">
                <a className="p-button p-button-outlined elev-btn-acao elev-config-link" href="/privacidade" target="_blank" rel="noopener">
                    Ver aviso de privacidade
                </a>
                <Button label="Baixar meus dados" outlined className="elev-btn-acao" loading={baixando} onClick={() => void baixar()} />
                {!admin && <Button label="Revogar consentimento" outlined className="elev-btn-acao" disabled={!!pendente("revogacao")} onClick={() => setConfirmar("revogacao")} />}
            </div>
            {pendente("revogacao") && <p className="elev-muted elev-letra-miuda">Revogação pedida em {dataBr(pendente("revogacao")!.criadoEm)}. A ELEV vai entrar em contato.</p>}
            {status && (
                <p role="status" className={status.ok ? "elev-aporte-feito" : "elev-erro-campo"}>
                    {status.texto}
                </p>
            )}
            {!admin && (
                <div className="elev-config-linha elev-config-perigo">
                    <div>
                        <strong>Encerrar conta</strong>
                        <span className="elev-muted">{pendente("encerramento") ? `Pedido enviado em ${dataBr(pendente("encerramento")!.criadoEm)}. A ELEV vai entrar em contato.` : "Só é possível sem contratos ativos nem saldo a receber."}</span>
                    </div>
                    <Button label="Pedir encerramento" outlined severity="danger" className="elev-btn-acao" disabled={!!pendente("encerramento")} onClick={() => setConfirmar("encerramento")} />
                </div>
            )}
            {confirmar && (
                <ConfirmarPedido
                    tipo={confirmar}
                    onFechar={() => setConfirmar(null)}
                    onFeito={async (texto) => {
                        setConfirmar(null);
                        setStatus({ ok: true, texto });
                        await onMudou();
                    }}
                />
            )}
        </Secao>
    );
};

const TEXTO_PEDIDO = {
    encerramento: {
        titulo: "Pedir encerramento da conta",
        corpo: "A ELEV confere se não há contratos ativos nem saldo a receber e encerra a sua conta. Os dados que a lei manda guardar (contratos e pagamentos) ficam arquivados pelo prazo legal.",
        botao: "Confirmar pedido",
        feito: "Pedido de encerramento enviado. A ELEV vai entrar em contato.",
    },
    revogacao: {
        titulo: "Revogar consentimento",
        corpo: "Você deixa de autorizar o uso dos seus dados para o que depende do seu consentimento. O que é necessário para os contratos em vigor e para obrigações legais continua sendo tratado até o fim deles.",
        botao: "Confirmar revogação",
        feito: "Pedido de revogação enviado. A ELEV vai entrar em contato.",
    },
} as const;

const ConfirmarPedido = ({ tipo, onFechar, onFeito }: { tipo: "encerramento" | "revogacao"; onFechar: () => void; onFeito: (texto: string) => Promise<void> }) => {
    const t = TEXTO_PEDIDO[tipo];
    const [erro, setErro] = useState<string | null>(null);
    const [enviando, setEnviando] = useState(false);
    const enviar = async () => {
        setEnviando(true);
        setErro(null);
        try {
            await api("POST", `/conta/${tipo}`);
            await onFeito(t.feito);
        } catch (err) {
            setErro(erroDe(err).message);
        } finally {
            setEnviando(false);
        }
    };
    return (
        <Dialog visible onHide={onFechar} header={t.titulo} className="elev-dialog" style={{ width: "min(480px, 94vw)" }}>
            <p className="elev-muted" style={{ marginTop: 0 }}>
                {t.corpo}
            </p>
            {erro && <Message severity="error" text={erro} className="elev-msg-bloco" />}
            <div className="elev-botoes">
                <Button type="button" label="Voltar" text onClick={onFechar} />
                <Button type="button" label={t.botao} severity="danger" loading={enviando} onClick={() => void enviar()} />
            </div>
        </Dialog>
    );
};
