import { type FormEvent, useEffect, useRef, useState } from "react";
import { Button } from "primereact/button";
import { Checkbox } from "primereact/checkbox";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Dialog } from "primereact/dialog";
import { Dropdown } from "primereact/dropdown";
import { InputText } from "primereact/inputtext";
import { InputTextarea } from "primereact/inputtextarea";
import { Message } from "primereact/message";
import { SelectButton } from "primereact/selectbutton";
import { TabPanel, TabView } from "primereact/tabview";
import { api, cpfFormatado, dataBr, ErroApi } from "../api/cliente";
import { type CadastroBarrado, type Conta, NOME_PERFIL, type Perfil, type Solicitacao, type Usuario } from "../api/tipos";
import { useApi } from "../api/useApi";
import { DADOS_VAZIOS, FormDadosPessoais, montarFormulario } from "../components/FormDadosPessoais";
import { rolavel } from "../components/Tabelas";
import { KpiCard } from "../components/KpiCard";
import { ConferirDocumentos } from "../components/ConferirDocumentos";

const STATUS_SOL: Record<Solicitacao["status"], { rotulo: string; classe: string }> = {
    pendente: { rotulo: "Pendente", classe: "is-ouro" },
    aprovada: { rotulo: "Aprovada", classe: "is-ativo" },
    recusada: { rotulo: "Recusada", classe: "is-erro" },
};

/** CPF com o meio à mostra (***.482.117-**), como na lista do design. */
const cpfMascarado = (cpf: string) => cpfFormatado(cpf).replace(/^\d{3}/, "***").replace(/\d{2}$/, "**");

/** Abre o documento (rota só de admin) numa aba nova, sem expor URL pública. */
const abrirDocumento = async (id: string) => {
    const aba = window.open("", "_blank");
    let r: Response;
    try {
        r = await fetch(`/api/admin/documentos/${encodeURIComponent(id)}`, { credentials: "same-origin" });
    } catch {
        aba?.close();
        alert("Não foi possível falar com o servidor. Tente de novo.");
        return;
    }
    if (!r.ok) {
        aba?.close();
        // o servidor diz o motivo (ex.: o arquivo não está mais guardado)
        const motivo = (await r.json().catch(() => null))?.erro?.mensagem;
        alert(`Não foi possível abrir o documento.${motivo ? `\n\n${motivo}` : ""}`);
        return;
    }
    const url = URL.createObjectURL(await r.blob());
    if (aba) aba.location.href = url;
    else window.open(url, "_blank");
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
};

/** Mensagem pronta do envio do acesso (WhatsApp e e-mail). */
const mensagemAcesso = (nome: string, link: string) =>
    `Olá, ${nome.split(/\s+/)[0]}! Sua conta na ELEV Invest foi aprovada. Para entrar, crie sua senha neste link (vale por 72 horas e só pode ser usado uma vez): ${link}`;

/**
 * Link de definição de senha e o envio do acesso: copiar, abrir o WhatsApp com a mensagem pronta (o admin escolhe
 * o contato) ou mandar por e-mail. Com a conta conhecida, o e-mail sai sozinho pelo e-mail do sistema para o
 * e-mail cadastrado (com um link novo, que passa a ser o mostrado); sem ela, abre o programa de e-mail.
 */
const LinkSenha = ({ link: linkInicial, nome, email, contaId }: { link: string; nome: string; email: string; contaId?: string }) => {
    const [copiado, setCopiado] = useState(false);
    const [link, setLink] = useState(linkInicial);
    const [enviando, setEnviando] = useState(false);
    const [envio, setEnvio] = useState<{ sev: "success" | "error"; texto: string } | null>(null);
    useEffect(() => setLink(linkInicial), [linkInicial]);
    const texto = mensagemAcesso(nome, link);
    const enviarEmail = async () => {
        if (!contaId) return;
        setEnviando(true);
        setEnvio(null);
        try {
            const r = await api<{ linkDefinirSenha: string; email: string }>("POST", `/admin/contas/${contaId}/link-senha/email`);
            setLink(r.linkDefinirSenha);
            setCopiado(false);
            setEnvio({ sev: "success", texto: `E-mail enviado para ${r.email}.` });
        } catch (e) {
            setEnvio({ sev: "error", texto: e instanceof ErroApi ? e.message : "Não foi possível enviar o e-mail." });
        } finally {
            setEnviando(false);
        }
    };
    return (
        <div className="elev-link-convite">
            <label htmlFor="link-senha" className="elev-link-titulo">
                Link para a pessoa criar a senha (válido por 72 h, uso único)
            </label>
            <div className="elev-link-acao">
                <InputText id="link-senha" value={link} readOnly onFocus={(e) => e.currentTarget.select()} />
                <Button
                    type="button"
                    label={copiado ? "Copiado" : "Copiar link"}
                    icon={copiado ? "pi pi-check" : "pi pi-copy"}
                    className="elev-btn-light"
                    onClick={() => navigator.clipboard?.writeText(link).then(() => setCopiado(true))}
                />
            </div>
            <div className="elev-envio-acesso" role="group" aria-label="Enviar o acesso">
                <a className="p-button p-button-outlined elev-btn-acao elev-envio-link" href={`https://wa.me/?text=${encodeURIComponent(texto)}`} target="_blank" rel="noopener noreferrer">
                    <i className="pi pi-whatsapp" aria-hidden="true" /> Enviar por WhatsApp
                </a>
                {contaId ? (
                    <Button
                        type="button"
                        label="Enviar por e-mail"
                        icon="pi pi-envelope"
                        outlined
                        className="elev-btn-acao elev-envio-link"
                        loading={enviando}
                        aria-label={`Enviar o link por e-mail para ${email}`}
                        onClick={() => void enviarEmail()}
                    />
                ) : (
                    <a
                        className="p-button p-button-outlined elev-btn-acao elev-envio-link"
                        href={`mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent("Seu acesso à ELEV Invest")}&body=${encodeURIComponent(texto)}`}
                    >
                        <i className="pi pi-envelope" aria-hidden="true" /> Enviar por e-mail
                    </a>
                )}
            </div>
            {envio && <Message severity={envio.sev} text={envio.texto} className="elev-msg-bloco" />}
            <p className="elev-muted elev-letra-miuda" style={{ margin: 0 }}>
                {contaId
                    ? `O WhatsApp abre com a mensagem pronta para você escolher o contato; o e-mail sai na hora, pelo e-mail da ELEV, para ${email}.`
                    : `O WhatsApp abre com a mensagem pronta para você escolher o contato; o e-mail abre já endereçado a ${email}.`}
            </p>
        </div>
    );
};

type LinksGerais = Record<"unico", { link: string; validade: string }>;

const LINKS_GERAIS = [
    {
        tipo: "unico",
        titulo: "Link de cadastro da ELEV",
        texto: "Um link só, para qualquer grupo. Quem se cadastra fica direto com a ELEV, no primeiro nível da rede, investe e ganha o próprio link de indicação. Na aprovação você pode passar a pessoa para alguém da rede.",
    },
] as const;

/** Link geral da ELEV: um só; quem se cadastra fica direto com a ELEV (sem indicador), a não ser que o admin escolha alguém na aprovação. */
const LinksGeraisElev = () => {
    const links = useApi(() => api<LinksGerais>("GET", "/admin/links-gerais"));
    const [copiado, setCopiado] = useState<string | null>(null);
    const [renovando, setRenovando] = useState<string | null>(null);
    const [aviso, setAviso] = useState("");
    const [erro, setErro] = useState<string | null>(null);
    const copiar = async (tipo: string, link: string) => {
        try {
            await navigator.clipboard.writeText(link);
        } catch {
            (document.getElementById(`link-geral-${tipo}`) as HTMLInputElement | null)?.select();
        }
        setCopiado(tipo);
        setAviso("Link copiado para a área de transferência.");
        setTimeout(() => setCopiado((c) => (c === tipo ? null : c)), 2500);
    };
    const renovar = async (tipo: string, titulo: string) => {
        if (!window.confirm(`Gerar um novo link para “${titulo}”? O link atual para de funcionar na hora para quem ainda não se cadastrou.`)) return;
        setRenovando(tipo);
        setErro(null);
        try {
            await api("POST", `/admin/links-gerais/${tipo}/renovar`);
            await links.recarregar();
            setAviso(`Novo link de “${titulo}” gerado. O anterior não funciona mais.`);
        } catch (e) {
            setErro(e instanceof ErroApi ? e.message : "Não foi possível gerar o novo link.");
        } finally {
            setRenovando(null);
        }
    };
    return (
        <div className="elev-links-gerais">
            {(links.erro || erro) && <Message severity="error" text={links.erro ?? erro ?? ""} className="elev-msg-bloco" />}
            {LINKS_GERAIS.map(({ tipo, titulo, texto }) => {
                const l = links.dados?.[tipo];
                return (
                    <div className="elev-link-convite" key={tipo}>
                        <div>
                            <label htmlFor={`link-geral-${tipo}`} className="elev-link-titulo">
                                {titulo}
                            </label>
                            <p className="elev-muted">{texto}</p>
                            {l && <p className="elev-muted elev-link-validade">Válido até {dataBr(l.validade)}</p>}
                        </div>
                        <div className="elev-link-acao">
                            <InputText id={`link-geral-${tipo}`} value={l?.link ?? "Carregando…"} readOnly onFocus={(e) => e.currentTarget.select()} />
                            <Button
                                label={copiado === tipo ? "Copiado" : "Copiar link"}
                                icon={copiado === tipo ? "pi pi-check" : "pi pi-copy"}
                                className="elev-btn-light"
                                aria-label={copiado === tipo ? "Copiado" : `Copiar link: ${titulo}`}
                                disabled={!l}
                                onClick={() => l && void copiar(tipo, l.link)}
                            />
                            <Button
                                icon="pi pi-refresh"
                                outlined
                                className="elev-btn-ghost"
                                aria-label={`Gerar novo link: ${titulo}`}
                                tooltip="Gerar novo link (o atual para de funcionar)"
                                tooltipOptions={{ position: "top" }}
                                loading={renovando === tipo}
                                disabled={!l}
                                onClick={() => void renovar(tipo, titulo)}
                            />
                        </div>
                    </div>
                );
            })}
            <p className="elev-muted elev-letra-miuda">Todo cadastro passa por análise aqui em Solicitações antes de virar conta.</p>
            <p className="elev-sr" aria-live="polite">
                {aviso}
            </p>
        </div>
    );
};

const nomeIndicador = (s: Solicitacao) => s.indicadorNome ?? (s.origem === "link_geral" ? "Link geral da ELEV" : "—");
const MOTIVO_BARRADO: Record<CadastroBarrado["motivo"], string> = {
    conta_existente: "CPF ou e-mail já tem conta",
    cadastro_em_analise: "Já tem cadastro em análise",
    cpf_e_email_de_contas_diferentes: "CPF e e-mail de contas diferentes",
};

/** Tira acentos, caixa e espaços repetidos, para comparar o que a pessoa escreveu com nomes e e-mails. */
const normalizar = (t: string) =>
    t
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/\s+/g, " ")
        .trim();

/** A conta cujo nome completo ou e-mail é igual ao que a pessoa escreveu. Só sugere quando há uma única. */
const contaQueBate = (texto: string | null | undefined, contas: Conta[]): Conta | null => {
    if (!texto) return null;
    const alvo = normalizar(texto);
    const iguais = contas.filter((c) => normalizar(c.nome) === alvo || normalizar(c.email) === alvo);
    return iguais.length === 1 ? iguais[0] : null;
};

const nomeOrigem = (s: Pick<Solicitacao, "origem">) => (s.origem === "link_geral" ? "Link geral da ELEV" : "Link de indicação");

/** Ações do cabeçalho da página (ficam no PageHeader, fora deste componente). */
export type AcaoCadastros = "links" | "nova" | null;

export const AdminCadastros = ({ usuario, acao, onAcao }: { usuario: Usuario; acao: AcaoCadastros; onAcao: (a: AcaoCadastros) => void }) => {
    const [aba, setAba] = useState(0);
    const [filtro, setFiltro] = useState<"pendente" | "todas">("pendente");
    const sols = useApi(() => api<{ itens: Solicitacao[] }>("GET", `/admin/solicitacoes?status=${filtro}`), [filtro]);
    const contas = useApi(() => api<{ itens: Conta[] }>("GET", "/admin/contas"));
    const barrados = useApi(() => api<{ itens: CadastroBarrado[] }>("GET", "/admin/cadastros-barrados"));
    const [aberta, setAberta] = useState<Solicitacao | null>(null);
    const [editando, setEditando] = useState<Conta | null>(null);
    const [linkGerado, setLinkGerado] = useState<{ id: string; nome: string; email: string; link: string } | null>(null);

    const recarregarTudo = () => {
        void sols.recarregar();
        void contas.recarregar();
        void barrados.recarregar();
    };
    // quem pode ser indicador: toda conta ativa de investidor (perfil único)
    const indicadores = (contas.dados?.itens ?? []).filter((c) => c.perfil === "usuario" && c.status === "ativo");
    const pendentes = (sols.dados?.itens ?? []).filter((s) => s.status === "pendente").length;
    const ativas = (contas.dados?.itens ?? []).filter((c) => c.status === "ativo");
    const investidores = ativas.filter((c) => c.perfil === "usuario");
    const semConsultor = investidores.filter((c) => !c.indicadorId).length;
    const comissaoLiberada = investidores.filter((c) => c.comissaoLiberada === 1).length;
    const kpi = (n: number) => (contas.dados ? String(n) : "…");

    const [avisoContas, setAvisoContas] = useState<{ sev: "success" | "error"; texto: string } | null>(null);
    const revogarLinks = async (c: Conta) => {
        if (!window.confirm(`Revogar os links de convite de ${c.nome}? Quem tiver os links atuais não conseguirá mais se cadastrar por eles.`)) return;
        try {
            await api("POST", `/admin/contas/${c.id}/convites/revogar`);
            setAvisoContas({ sev: "success", texto: `Links de ${c.nome} revogados. Um link novo aparece para a pessoa quando ela abrir Meus licenciados.` });
        } catch (e) {
            setAvisoContas({ sev: "error", texto: e instanceof ErroApi ? e.message : "Não foi possível revogar." });
        }
    };

    const [emMassa, setEmMassa] = useState<"comissao" | "acesso" | null>(null);
    const [falhasEnvio, setFalhasEnvio] = useState<{ nome: string; email: string }[]>([]);
    const guardadas = investidores.filter((c) => c.comissaoLiberada !== 1).length;
    const liberarTodas = async () => {
        if (!window.confirm(`Liberar a comissão de ${guardadas === 1 ? "1 conta" : `${guardadas} contas`} que está guardada? As comissões já geradas passam a entrar no saque.`)) return;
        setEmMassa("comissao");
        setFalhasEnvio([]);
        try {
            const r = await api<{ liberadas: number }>("POST", "/admin/contas/liberar-comissao-todas", {});
            setAvisoContas({ sev: "success", texto: r.liberadas === 1 ? "Comissão liberada em 1 conta." : `Comissão liberada em ${r.liberadas} contas.` });
            await contas.recarregar();
        } catch (e) {
            setAvisoContas({ sev: "error", texto: e instanceof ErroApi ? e.message : "Não foi possível liberar as comissões." });
        } finally {
            setEmMassa(null);
        }
    };
    // "Enviar acesso a todos" roda em segundo plano no servidor: aqui só acompanhamos o andamento
    type EnvioMassa = { iniciadoEm: string; terminadoEm: string | null; total: number; enviados: number; falhas: { nome: string; email: string }[] };
    const [envio, setEnvio] = useState<EnvioMassa | null>(null);
    const acompanhar = useRef<number | null>(null);
    const pararDeAcompanhar = () => {
        if (acompanhar.current) window.clearInterval(acompanhar.current);
        acompanhar.current = null;
    };
    const mostrarEnvio = (e: EnvioMassa | null) => {
        setEnvio(e);
        if (!e) return;
        if (!e.terminadoEm) return;
        pararDeAcompanhar();
        setEmMassa(null);
        setFalhasEnvio(e.falhas);
        setAvisoContas({
            sev: e.falhas.length ? "error" : "success",
            texto: `${e.enviados === 1 ? "1 e-mail enviado" : `${e.enviados} e-mails enviados`}${e.falhas.length ? `; ${e.falhas.length} não foram enviados (lista abaixo). Para esses, use o botão da chave.` : "."}`,
        });
    };
    const comecarAcompanhar = () => {
        pararDeAcompanhar();
        setEmMassa("acesso");
        acompanhar.current = window.setInterval(() => {
            void api<{ envio: EnvioMassa | null }>("GET", "/admin/contas/enviar-acesso-todos")
                .then((r) => mostrarEnvio(r.envio))
                .catch(() => {});
        }, 2000);
    };
    useEffect(() => {
        // abriu a tela com um envio em andamento (ex.: recarregou a página): continua mostrando o andamento
        void api<{ envio: EnvioMassa | null }>("GET", "/admin/contas/enviar-acesso-todos")
            .then((r) => {
                if (r.envio && !r.envio.terminadoEm) {
                    setEnvio(r.envio);
                    comecarAcompanhar();
                }
            })
            .catch(() => {});
        return pararDeAcompanhar;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    const enviarATodos = async () => {
        if (!window.confirm(`Enviar o e-mail de criar ou redefinir a senha para ${investidores.length === 1 ? "1 investidor ativo" : `os ${investidores.length} investidores ativos`}? Os e-mails saem aos poucos (cerca de 20 por minuto) e o link vale por 72 horas. Quem já tem senha continua com ela até usar o link.`)) return;
        setFalhasEnvio([]);
        setAvisoContas(null);
        try {
            const r = await api<EnvioMassa>("POST", "/admin/contas/enviar-acesso-todos", {});
            setEnvio(r);
            comecarAcompanhar();
        } catch (e) {
            setAvisoContas({ sev: "error", texto: e instanceof ErroApi ? e.message : "Não foi possível começar o envio dos e-mails." });
        }
    };
    const envioAndamento = envio && !envio.terminadoEm ? envio : null;

    const gerarLink = async (c: Conta) => {
        const r = await api<{ linkDefinirSenha: string }>("POST", `/admin/contas/${c.id}/link-senha`);
        setLinkGerado({ id: c.id, nome: c.nome, email: c.email, link: r.linkDefinirSenha });
    };

    return (
        <>
            <section aria-label="Indicadores" className="elev-row elev-kpis elev-kpis-visao elev-kpis-cadastros">
                <KpiCard label="Aguardando análise" value={sols.dados ? String(pendentes) : "…"} icon="pi pi-inbox" contexto={pendentes === 1 ? "cadastro para analisar" : "cadastros para analisar"} />
                <KpiCard label="Investidores ativos" value={kpi(investidores.length)} icon="pi pi-users" />
                <KpiCard label="Comissão liberada" value={kpi(comissaoLiberada)} icon="pi pi-percentage" contexto="contas que já recebem comissão" />
                <KpiCard label="Sem indicador" value={kpi(semConsultor)} icon="pi pi-user" contexto="investidores direto com a ELEV" />
            </section>
            <section className="elev-card elev-cadastros" aria-label="Cadastros e contas">
            {aba === 0 && (
                <div className="elev-cadastros-filtro">
                    <span id="filtro-solicitacoes" className="elev-muted">
                        Mostrar
                    </span>
                    <SelectButton
                        value={filtro}
                        onChange={(e) => e.value && setFiltro(e.value)}
                        options={[
                            { label: "Pendentes", value: "pendente" },
                            { label: "Todas", value: "todas" },
                        ]}
                        aria-label="Filtrar solicitações"
                        className="elev-select"
                    />
                </div>
            )}
            <TabView activeIndex={aba} onTabChange={(e) => setAba(e.index)} className="elev-abas elev-abas-pilula">
                <TabPanel header={`Solicitações${filtro === "pendente" && sols.dados ? ` (${pendentes})` : ""}`}>
                    <div>
                        {sols.erro && <Message severity="error" text={sols.erro} />}
                        <DataTable
                            value={sols.dados?.itens ?? []}
                            loading={sols.carregando}
                            dataKey="id"
                            emptyMessage={filtro === "pendente" ? "Nenhum cadastro aguardando análise." : "Nenhuma solicitação."}
                            className="elev-table" responsiveLayout="stack" breakpoint="760px" size="small"
                            pt={rolavel("Solicitações de cadastro")}
                        >
                            <Column
                                header="Nome"
                                body={(s: Solicitacao) => (
                                    <span className="elev-nome-cpf">
                                        <span className="elev-forte">{s.nome}</span>
                                        <span className="elev-muted">{cpfMascarado(s.cpf)}</span>
                                    </span>
                                )}
                            />
                            <Column header="Origem" body={nomeOrigem} />
                            <Column
                                header="Indicado por"
                                body={(s: Solicitacao) =>
                                    s.indicadorNome ? (
                                        s.indicadorNome
                                    ) : s.origem === "link_geral" ? (
                                        <>
                                            <span className="elev-valor-ganho">Direto ELEV</span>
                                            {s.status === "pendente" && s.quemIndicou && <span className="elev-muted elev-letra-miuda" style={{ display: "block" }}>Disse: {s.quemIndicou}</span>}
                                        </>
                                    ) : (
                                        "—"
                                    )
                                }
                            />
                            <Column header="Enviado em" body={(s: Solicitacao) => dataBr(s.criadoEm)} />
                            <Column header="Status" body={(s: Solicitacao) => <span className={`elev-pilula ${STATUS_SOL[s.status].classe}`}>{STATUS_SOL[s.status].rotulo}</span>} />
                            <Column
                                header={<span className="p-hidden-accessible">Ações</span>}
                                body={(s: Solicitacao) => (
                                    <Button label="Analisar" size="small" outlined className="elev-btn-ghost" aria-label={`Analisar cadastro de ${s.nome}`} onClick={() => setAberta(s)} />
                                )}
                            />
                        </DataTable>
                    </div>
                </TabPanel>
                <TabPanel header="Contas">
                    <div>
                        {contas.erro && <Message severity="error" text={contas.erro} />}
                        <div className="elev-contas-massa">
                            <Button
                                label="Liberar comissão de todas"
                                icon="pi pi-unlock"
                                outlined
                                className="elev-btn-ghost"
                                loading={emMassa === "comissao"}
                                disabled={!contas.dados || guardadas === 0 || emMassa !== null}
                                onClick={() => void liberarTodas()}
                            />
                            <Button
                                label="Enviar acesso a todos"
                                icon="pi pi-envelope"
                                outlined
                                className="elev-btn-ghost"
                                loading={emMassa === "acesso"}
                                disabled={!contas.dados || investidores.length === 0 || emMassa !== null}
                                onClick={() => void enviarATodos()}
                            />
                        </div>
                        <ConferirDocumentos />
                        {envioAndamento && (
                            <p className="elev-envio-andamento" role="status">
                                <i className="pi pi-spin pi-spinner" aria-hidden="true" /> Enviando e-mails: {envioAndamento.enviados + envioAndamento.falhas.length} de {envioAndamento.total}. Pode sair desta tela: o envio continua no servidor.
                            </p>
                        )}
                        {avisoContas && <Message severity={avisoContas.sev} text={avisoContas.texto} className="elev-msg-bloco" role="status" />}
                        {falhasEnvio.length > 0 && (
                            <ul className="elev-lista-falhas" aria-label="E-mails não enviados">
                                {falhasEnvio.map((f) => (
                                    <li key={f.email}>
                                        {f.nome} · {f.email}
                                    </li>
                                ))}
                            </ul>
                        )}
                        <DataTable value={contas.dados?.itens ?? []} loading={contas.carregando} dataKey="id" className="elev-table" responsiveLayout="stack" breakpoint="760px" size="small" pt={rolavel("Contas")}>
                            <Column
                                header="Nome"
                                body={(c: Conta) =>
                                    c.perfil === "admin" ? (
                                        <span className="elev-nome-elev">
                                            {c.nome} <span className="elev-pilula is-ouro">ELEV</span>
                                        </span>
                                    ) : (
                                        c.nome
                                    )
                                }
                            />
                            <Column header="E-mail" field="email" />
                            <Column header="CPF" body={(c: Conta) => cpfFormatado(c.cpf)} />
                            <Column header="Perfil" body={(c: Conta) => NOME_PERFIL[c.perfil]} />
                            <Column header="Indicador" body={(c: Conta) => c.indicadorNome ?? "—"} />
                            <Column
                                header="Comissão"
                                body={(c: Conta) =>
                                    c.perfil === "admin" ? (
                                        "—"
                                    ) : (
                                        <span className={`elev-pilula ${c.comissaoLiberada ? "is-ativo" : "is-ouro"}`}>{c.comissaoLiberada ? "Liberada" : "Guardada"}</span>
                                    )
                                }
                            />
                            <Column header="Origem" body={(c: Conta) => (c.origem === "convite" ? "Convite" : c.origem === "manual" ? "Manual" : "Sistema")} />
                            <Column
                                header={<span className="p-hidden-accessible">Ações</span>}
                                body={(c: Conta) => (
                                    <div className="elev-acoes-linha">
                                        {c.documentoId && (
                                            <Button icon="pi pi-id-card" size="small" text rounded aria-label={`Ver documento de ${c.nome}`} onClick={() => void abrirDocumento(c.documentoId!)} />
                                        )}
                                        {c.id !== usuario.id && <Button icon="pi pi-pencil" size="small" text rounded aria-label={`Editar ${c.nome}`} onClick={() => setEditando(c)} />}
                                        {c.perfil === "usuario" && c.status === "ativo" && (
                                            <Button icon="pi pi-ban" size="small" text rounded aria-label={`Revogar links de convite de ${c.nome}`} onClick={() => void revogarLinks(c)} />
                                        )}
                                        {c.id !== usuario.id && <Button icon="pi pi-key" size="small" text rounded aria-label={`Gerar link de senha para ${c.nome}`} onClick={() => void gerarLink(c)} />}
                                    </div>
                                )}
                            />
                        </DataTable>
                    </div>
                </TabPanel>
                <TabPanel header={`Barrados${barrados.dados ? ` (${barrados.dados.itens.length})` : ""}`}>
                    <div>
                        <p className="elev-muted">
                            Quem tentou se cadastrar com um CPF ou e-mail que já tinha conta ou cadastro em análise. A pessoa viu o aviso na tela e nada foi gravado como cadastro.
                        </p>
                        {barrados.erro && <Message severity="error" text={barrados.erro} />}
                        <DataTable
                            value={barrados.dados?.itens ?? []}
                            loading={barrados.carregando}
                            dataKey="id"
                            emptyMessage="Nenhum cadastro barrado."
                            className="elev-table" responsiveLayout="stack" breakpoint="760px" size="small"
                            pt={rolavel("Cadastros barrados")}
                        >
                            <Column
                                header="Nome"
                                body={(b: CadastroBarrado) => (
                                    <span className="elev-nome-cpf">
                                        <span className="elev-forte">{b.nome}</span>
                                        <span className="elev-muted">{cpfMascarado(b.cpf)}</span>
                                    </span>
                                )}
                            />
                            <Column header="E-mail" field="email" />
                            <Column header="Motivo" body={(b: CadastroBarrado) => MOTIVO_BARRADO[b.motivo]} />
                            <Column header="Origem" body={nomeOrigem} />
                            <Column header="Indicado por" body={(b: CadastroBarrado) => b.indicadorNome ?? (b.origem === "link_geral" ? "Direto ELEV" : "—")} />
                            <Column header="Tentou em" body={(b: CadastroBarrado) => dataBr(b.criadoEm)} />
                        </DataTable>
                    </div>
                </TabPanel>
            </TabView>
            </section>

            <Dialog visible={acao === "links"} onHide={() => onAcao(null)} header="Links de cadastro" className="elev-dialog" style={{ width: "min(640px, 96vw)" }}>
                <LinksGeraisElev />
            </Dialog>

            {aberta && (
                <AnaliseSolicitacao
                    sol={aberta}
                    indicadores={indicadores}
                    onFechar={() => setAberta(null)}
                    onMudou={(s) => {
                        setAberta(s);
                        recarregarTudo();
                    }}
                />
            )}
            {acao === "nova" && (
                <NovaConta
                    indicadores={indicadores}
                    onFechar={() => onAcao(null)}
                    onCriada={() => {
                        void contas.recarregar();
                    }}
                />
            )}
            {editando && (
                <EditarConta
                    conta={editando}
                    indicadores={indicadores}
                    onFechar={() => setEditando(null)}
                    onSalva={() => {
                        setEditando(null);
                        void contas.recarregar();
                    }}
                />
            )}
            <Dialog visible={!!linkGerado} onHide={() => setLinkGerado(null)} header={`Novo link de senha • ${linkGerado?.nome ?? ""}`} className="elev-dialog" style={{ width: "min(560px, 94vw)" }}>
                {linkGerado && <LinkSenha key={linkGerado.id} link={linkGerado.link} nome={linkGerado.nome} email={linkGerado.email} contaId={linkGerado.id} />}
                <p className="elev-muted elev-letra-miuda">Gerar um novo link invalida os anteriores.</p>
            </Dialog>
        </>
    );
};

const Dado = ({ rotulo, valor }: { rotulo: string; valor: string }) => (
    <div className="elev-dado">
        <dt>{rotulo}</dt>
        <dd>{valor || "—"}</dd>
    </div>
);

const AnaliseSolicitacao = ({
    sol,
    indicadores,
    onFechar,
    onMudou,
}: {
    sol: Solicitacao;
    indicadores: Conta[];
    onFechar: () => void;
    onMudou: (s: Solicitacao) => void;
}) => {
    // Só cadastros do link geral deixam escolher: por padrão ficam direto com a ELEV; quem veio pelo link de uma pessoa já tem o vínculo fixo.
    const escolheIndicador = sol.status === "pendente" && sol.origem === "link_geral";
    // "Quem te indicou?": se o que a pessoa escreveu bate com o nome ou o e-mail de uma só conta, ela já vem sugerida
    const sugerido = escolheIndicador ? contaQueBate(sol.quemIndicou, indicadores) : null;
    const [indicadorId, setIndicadorId] = useState<string | null>(sugerido?.id ?? null);
    const [motivo, setMotivo] = useState("");
    const [recusando, setRecusando] = useState(false);
    const [enviando, setEnviando] = useState(false);
    const [erro, setErro] = useState<string | null>(null);
    const [resultado, setResultado] = useState<{ contaId: string; link: string | null; jaAprovada: boolean; indicador: string | null; emailEnviado: boolean; emailFalhou: boolean } | null>(null);

    const [erroIndicador, setErroIndicador] = useState<string | null>(null);

    const aprovar = async () => {
        setEnviando(true);
        setErro(null);
        setErroIndicador(null);
        try {
            const r = await api<{
                jaAprovada: boolean;
                linkDefinirSenha: string | null;
                emailEnviado?: boolean;
                emailFalhou?: boolean;
                conta: { id: string; indicadorId: string | null; indicadorNome: string | null };
            }>(
                "POST",
                `/admin/solicitacoes/${sol.id}/aprovar`,
                escolheIndicador ? { indicadorId } : {},
            );
            setResultado({ contaId: r.conta.id, link: r.linkDefinirSenha, jaAprovada: r.jaAprovada, indicador: r.conta.indicadorNome, emailEnviado: !!r.emailEnviado, emailFalhou: !!r.emailFalhou });
            onMudou({ ...sol, status: "aprovada", usuarioId: r.conta.id, indicadorId: r.conta.indicadorId, indicadorNome: r.conta.indicadorNome });
        } catch (e) {
            if (e instanceof ErroApi && e.campos.indicadorId) setErroIndicador(e.campos.indicadorId);
            else setErro(e instanceof ErroApi ? e.message : "Não foi possível aprovar.");
        } finally {
            setEnviando(false);
        }
    };
    const recusar = async (e: FormEvent) => {
        e.preventDefault();
        setEnviando(true);
        setErro(null);
        try {
            await api("POST", `/admin/solicitacoes/${sol.id}/recusar`, { motivo });
            onMudou({ ...sol, status: "recusada", motivoRecusa: motivo });
            setRecusando(false);
        } catch (err) {
            setErro(err instanceof ErroApi ? (Object.values(err.campos)[0] ?? err.message) : "Não foi possível recusar.");
        } finally {
            setEnviando(false);
        }
    };

    const endereco = `${sol.logradouro}, ${sol.numero}${sol.complemento ? ` – ${sol.complemento}` : ""} • ${sol.bairro} • ${sol.cidade}/${sol.uf} • CEP ${sol.cep.replace(/(\d{5})(\d{3})/, "$1-$2")}`;

    return (
        <Dialog visible onHide={onFechar} header={`Cadastro de ${sol.nome}`} className="elev-dialog elev-analise" style={{ width: "min(640px, 96vw)" }}>
            <p className="elev-analise-origem">
                <span className="elev-eyebrow-ouro">Análise do cadastro</span>
                {sol.origem === "link_geral" ? "Veio pelo link geral da ELEV" : "Veio pelo link de indicação de uma pessoa"} · {sol.indicadorNome ?? (sol.origem === "link_geral" ? "direto com a ELEV" : "sem indicador")}
            </p>
            <dl className="elev-dados">
                <Dado rotulo="Veio pelo link" valor={sol.origem === "link_geral" ? "Link geral da ELEV" : "Link de indicação"} />
                <Dado rotulo="Indicado por" valor={nomeIndicador(sol)} />
                {sol.origem === "link_geral" && <Dado rotulo="Disse que foi indicado por" valor={sol.quemIndicou ?? "Não informou"} />}
                <Dado rotulo="CPF" valor={cpfFormatado(sol.cpf)} />
                <Dado rotulo="E-mail" valor={sol.email} />
                <Dado rotulo="Nascimento" valor={dataBr(sol.dataNascimento)} />
                <Dado rotulo="Enviado em" valor={dataBr(sol.criadoEm)} />
                <Dado
                    rotulo="Aceite do aviso de privacidade"
                    valor={sol.consentimentoEm ? `${dataBr(sol.consentimentoEm)} • versão ${sol.consentimentoVersao}` : "Não registrado (cadastro anterior ao aceite)"}
                />
                <Dado rotulo="Endereço" valor={endereco} />
            </dl>
            <Button label="Ver documento com foto" icon="pi pi-id-card" outlined className="elev-btn-ghost" onClick={() => void abrirDocumento(sol.documentoId)} />

            {erro && <Message severity="error" text={erro} className="elev-msg-bloco" />}

            {resultado && (
                <div className="elev-msg-bloco" role="status">
                    <Message
                        severity="success"
                        text={
                            resultado.jaAprovada
                                ? "Já estava aprovada: mesma conta e mesmo vínculo, nada foi duplicado."
                                : `Conta ativada${resultado.indicador ? `, vinculada a ${resultado.indicador}` : ""}.`
                        }
                    />
                    {resultado.emailEnviado && (
                        <p className="elev-aporte-feito">
                            <i className="pi pi-envelope" aria-hidden="true" /> Login e senha provisória enviados para <strong>{sol.email}</strong>. No primeiro acesso, a pessoa cria a própria senha.
                        </p>
                    )}
                    {resultado.emailFalhou && <Message severity="warn" text="Não foi possível enviar o e-mail com o acesso. Repasse o link abaixo para a pessoa criar a senha." className="elev-msg-bloco" />}
                    {resultado.link && <LinkSenha link={resultado.link} nome={sol.nome} email={sol.email} contaId={resultado.contaId} />}
                </div>
            )}

            {sol.status === "recusada" && <Message severity="warn" text={`Recusada: ${sol.motivoRecusa ?? ""}`} className="elev-msg-bloco" />}

            {sol.status !== "recusada" && !recusando && (
                <div className="elev-analise-acoes">
                    {escolheIndicador && (
                        <div className="elev-field">
                            <label htmlFor="aprovacao-indicador">Passar para outra pessoa da rede (opcional)</label>
                            <Dropdown
                                inputId="aprovacao-indicador"
                                value={indicadorId}
                                options={indicadores}
                                optionLabel="nome"
                                optionValue="id"
                                onChange={(e) => {
                                    setIndicadorId(e.value ?? null);
                                    setErroIndicador(null);
                                }}
                                placeholder="Fica direto com a ELEV"
                                showClear
                                filter
                                invalid={!!erroIndicador}
                                pt={
                                    {
                                        select: { "aria-hidden": true },
                                        input: {
                                            "aria-describedby": erroIndicador ? "aprovacao-indicador-ajuda aprovacao-indicador-erro" : "aprovacao-indicador-ajuda",
                                            "aria-invalid": !!erroIndicador || undefined,
                                        },
                                    } as object
                                }
                            />
                            <small id="aprovacao-indicador-ajuda" className="elev-muted">
                                {sugerido
                                    ? `Sugerido pelo que a pessoa respondeu em “Quem te indicou?”: ${sugerido.nome}. Confira antes de aprovar. `
                                    : sol.quemIndicou
                                      ? `A pessoa respondeu “${sol.quemIndicou}” em “Quem te indicou?”: procure na lista. `
                                      : ""}
                                Sem escolher, a pessoa fica direto com a ELEV, no primeiro nível da rede, e os aportes dela não geram comissão. Escolhendo, ela entra na rede da pessoa escolhida, e as comissões vão para essa pessoa e para as duas acima dela.
                            </small>
                            {erroIndicador && (
                                <small id="aprovacao-indicador-erro" className="elev-erro-campo">
                                    {erroIndicador}
                                </small>
                            )}
                        </div>
                    )}
                    <div className="elev-botoes">
                        {sol.status === "pendente" && <Button label="Recusar" icon="pi pi-times" outlined severity="danger" onClick={() => setRecusando(true)} />}
                        <Button
                            label={sol.status === "aprovada" ? "Aprovar de novo" : "Aprovar"}
                            icon="pi pi-check"
                            className="elev-btn-light elev-btn-neon"
                            loading={enviando}
                            onClick={() => void aprovar()}
                        />
                    </div>
                </div>
            )}

            {recusando && (
                <form onSubmit={recusar} className="elev-analise-acoes">
                    <div className="elev-field">
                        <label htmlFor="motivo-recusa">Motivo da recusa</label>
                        <InputTextarea id="motivo-recusa" value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} autoResize />
                    </div>
                    <div className="elev-botoes">
                        <Button type="button" label="Voltar" text onClick={() => setRecusando(false)} />
                        <Button type="submit" label="Confirmar recusa" severity="danger" loading={enviando} />
                    </div>
                </form>
            )}
        </Dialog>
    );
};

/** Investidor sem indicador fica direto com a ELEV (os aportes dele não geram comissão). */
const CAMPO_INDICADOR = { rotulo: "Indicador (opcional)", placeholder: "Sem indicador (direto ELEV – sem comissão)", limpar: true };


const OPCOES_PERFIL: { label: string; value: Perfil }[] = [
    { label: "Investidor", value: "usuario" },
    { label: "Administrador", value: "admin" },
];

type DadosAdmin = { nome: string; email: string; senha: string };

/** Novo administrador: só nome, e-mail e a senha definida por quem cria (sem CPF, endereço ou documento). */
const CamposAdministrador = ({ valores, onChange, erros }: { valores: DadosAdmin; onChange: (v: DadosAdmin) => void; erros: Record<string, string> }) => {
    const campo = (id: keyof DadosAdmin, rotulo: string, props: { type?: string; autoComplete: string; ajuda?: string }) => {
        const erro = erros[id];
        const descr = [props.ajuda ? `nova-admin-${id}-ajuda` : null, erro ? `nova-admin-${id}-erro` : null].filter(Boolean).join(" ") || undefined;
        return (
            <div className="elev-field">
                <label htmlFor={`nova-admin-${id}`}>{rotulo}</label>
                <InputText
                    id={`nova-admin-${id}`}
                    type={props.type ?? "text"}
                    autoComplete={props.autoComplete}
                    value={valores[id]}
                    onChange={(e) => onChange({ ...valores, [id]: e.target.value })}
                    invalid={!!erro}
                    aria-invalid={!!erro || undefined}
                    aria-describedby={descr}
                />
                {props.ajuda && (
                    <small id={`nova-admin-${id}-ajuda`} className="elev-muted">
                        {props.ajuda}
                    </small>
                )}
                {erro && (
                    <small id={`nova-admin-${id}-erro`} className="elev-erro-campo">
                        {erro}
                    </small>
                )}
            </div>
        );
    };
    return (
        <div className="elev-form-grid">
            {campo("nome", "Nome completo", { autoComplete: "off" })}
            {campo("email", "E-mail", { type: "email", autoComplete: "off" })}
            {campo("senha", "Senha", { type: "password", autoComplete: "new-password", ajuda: "Mínimo de 10 caracteres. Passe a senha para a pessoa por um canal seguro." })}
        </div>
    );
};

const NovaConta = ({ indicadores, onFechar, onCriada }: { indicadores: Conta[]; onFechar: () => void; onCriada: () => void }) => {
    const [dados, setDados] = useState(DADOS_VAZIOS);
    const [perfil, setPerfil] = useState<Perfil>("usuario");
    const [indicadorId, setIndicadorId] = useState<string | null>(null);
    const [documento, setDocumento] = useState<File | null>(null);
    const [declarado, setDeclarado] = useState(false);
    const [erros, setErros] = useState<Record<string, string>>({});
    const [erro, setErro] = useState<string | null>(null);
    const [enviando, setEnviando] = useState(false);
    const [link, setLink] = useState<string | null>(null);
    const [contaCriada, setContaCriada] = useState<string | undefined>(undefined);
    const [acesso, setAcesso] = useState<{ emailEnviado: boolean; emailFalhou: boolean } | null>(null);
    const [admin, setAdmin] = useState({ nome: "", email: "", senha: "" });
    const [adminCriado, setAdminCriado] = useState<string | null>(null);

    const salvar = async (e: FormEvent) => {
        e.preventDefault();
        setEnviando(true);
        setErro(null);
        setErros({});
        try {
            if (perfil === "admin") {
                // administrador da equipe: só nome, e-mail e a senha escolhida aqui
                await api("POST", "/admin/administradores", admin);
                setAdminCriado(admin.email.trim().toLowerCase());
            } else {
                const r = await api<{ contaId: string; linkDefinirSenha: string | null; emailEnviado?: boolean; emailFalhou?: boolean }>(
                    "POST",
                    "/admin/contas",
                    montarFormulario(dados, documento, { perfil, indicadorId: indicadorId ?? "", consentimentoDeclarado: declarado ? "true" : "" }),
                );
                setLink(r.linkDefinirSenha);
                setContaCriada(r.contaId);
                setAcesso({ emailEnviado: !!r.emailEnviado, emailFalhou: !!r.emailFalhou });
            }
            onCriada();
        } catch (err) {
            if (err instanceof ErroApi) {
                setErros(err.campos);
                setErro(err.message);
            } else setErro("Não foi possível criar a conta.");
        } finally {
            setEnviando(false);
        }
    };

    return (
        <Dialog visible onHide={onFechar} header="Nova conta" className="elev-dialog" style={{ width: "min(720px, 96vw)" }}>
            {adminCriado ? (
                <div role="status">
                    <Message severity="success" text={`Administrador criado. Ele já pode entrar com ${adminCriado} e a senha que você definiu.`} className="elev-msg-bloco" />
                    <div className="elev-botoes">
                        <Button type="button" label="Fechar" className="elev-btn-light" onClick={onFechar} />
                    </div>
                </div>
            ) : acesso ? (
                <div role="status">
                    <Message severity="success" text="Conta criada e ativa." className="elev-msg-bloco" />
                    {acesso.emailEnviado && (
                        <p className="elev-aporte-feito">
                            <i className="pi pi-envelope" aria-hidden="true" /> Login e senha provisória enviados para <strong>{dados.email.trim().toLowerCase()}</strong>. No primeiro acesso, a pessoa cria a própria senha.
                        </p>
                    )}
                    {acesso.emailFalhou && <Message severity="warn" text="Não foi possível enviar o e-mail com o acesso. Repasse o link abaixo para a pessoa criar a senha." className="elev-msg-bloco" />}
                    {link && <LinkSenha link={link} nome={dados.nome} email={dados.email.trim().toLowerCase()} contaId={contaCriada} />}
                    {acesso.emailEnviado && (
                        <div className="elev-botoes">
                            <Button type="button" label="Fechar" className="elev-btn-light" onClick={onFechar} />
                        </div>
                    )}
                </div>
            ) : (
                <form onSubmit={salvar} noValidate>
                    {erro && <Message severity="error" text={erro} className="elev-msg-bloco" />}
                    <div className="elev-form-grid">
                        <div className="elev-field">
                            <span id="nova-perfil" className="elev-rotulo">
                                Perfil
                            </span>
                            <SelectButton value={perfil} onChange={(e) => e.value && setPerfil(e.value)} options={OPCOES_PERFIL} aria-labelledby="nova-perfil" className="elev-select" />
                        </div>
                        {perfil !== "admin" && (
                            <div className="elev-field">
                                <label htmlFor="nova-indicador">{CAMPO_INDICADOR.rotulo}</label>
                                <Dropdown
                                    inputId="nova-indicador"
                                    value={indicadorId}
                                    options={indicadores}
                                    optionLabel="nome"
                                    optionValue="id"
                                    onChange={(e) => setIndicadorId(e.value ?? null)}
                                    placeholder={CAMPO_INDICADOR.placeholder}
                                    showClear={CAMPO_INDICADOR.limpar}
                                    filter
                                    pt={
                                        {
                                            select: { "aria-hidden": true },
                                            input: {
                                                "aria-invalid": !!erros.indicadorId || undefined,
                                                "aria-describedby": erros.indicadorId ? "nova-indicador-erro" : undefined,
                                            },
                                        } as object
                                    }
                                    invalid={!!erros.indicadorId}
                                />
                                {erros.indicadorId && (
                                    <small id="nova-indicador-erro" className="elev-erro-campo">
                                        {erros.indicadorId}
                                    </small>
                                )}
                            </div>
                        )}
                    </div>
                    {perfil === "admin" ? (
                        <CamposAdministrador valores={admin} onChange={setAdmin} erros={erros} />
                    ) : (
                    <>
                    <FormDadosPessoais valores={dados} onChange={setDados} erros={erros} documento={documento} onDocumento={setDocumento} prefixo="nova" />
                    <div className="elev-aceite">
                        <Checkbox
                            inputId="nova-declaracao"
                            checked={declarado}
                            onChange={(e) => setDeclarado(!!e.checked)}
                            invalid={!!erros.consentimentoDeclarado}
                            pt={{ input: erros.consentimentoDeclarado ? { "aria-invalid": true, "aria-describedby": "nova-declaracao-erro" } : {} } as object}
                        />
                        <label htmlFor="nova-declaracao">
                            Declaro que o titular leu o{" "}
                            <a href="/privacidade" target="_blank" rel="noopener" className="elev-login-link">
                                aviso de privacidade
                            </a>{" "}
                            e autorizou o tratamento dos dados e do documento.
                        </label>
                    </div>
                    {erros.consentimentoDeclarado && (
                        <small id="nova-declaracao-erro" className="elev-erro-campo">
                            {erros.consentimentoDeclarado}
                        </small>
                    )}
                    </>
                    )}
                    <div className="elev-botoes">
                        <Button type="button" label="Cancelar" text onClick={onFechar} />
                        <Button type="submit" label={perfil === "admin" ? "Criar administrador" : "Criar conta"} icon="pi pi-check" className="elev-btn-light" loading={enviando} />
                    </div>
                </form>
            )}
        </Dialog>
    );
};

const EditarConta = ({ conta, indicadores, onFechar, onSalva }: { conta: Conta; indicadores: Conta[]; onFechar: () => void; onSalva: () => void }) => {
    const [nome, setNome] = useState(conta.nome);
    const [erroNome, setErroNome] = useState<string | null>(null);
    const [perfil, setPerfil] = useState<Perfil>(conta.perfil);
    const [indicadorId, setIndicadorId] = useState<string | null>(conta.indicadorId);
    // conta antiga ligada a um admin: o admin aparece como "ELEV" na lista de indicadores
    const opcoesIndicador = [
        ...(conta.indicadorId && !indicadores.some((c) => c.id === conta.indicadorId) ? [{ id: conta.indicadorId, nome: conta.indicadorNome ?? "ELEV" }] : []),
        ...indicadores.filter((c) => c.id !== conta.id),
    ];
    const [comissaoLiberada, setComissaoLiberada] = useState(conta.comissaoLiberada === 1);
    const [erro, setErro] = useState<string | null>(null);
    const [erroIndicador, setErroIndicador] = useState<string | null>(null);
    const [enviando, setEnviando] = useState(false);

    const salvar = async (e: FormEvent) => {
        e.preventDefault();
        setEnviando(true);
        setErro(null);
        setErroIndicador(null);
        setErroNome(null);
        const nomeNovo = nome.trim() !== conta.nome ? { nome: nome.trim() } : {};
        try {
            await api("PATCH", `/admin/contas/${conta.id}`, perfil === "admin" ? { ...nomeNovo, perfil, indicadorId: null } : { ...nomeNovo, perfil, indicadorId, comissaoLiberada });
            onSalva();
        } catch (err) {
            if (err instanceof ErroApi && err.campos.nome) setErroNome(err.campos.nome);
            else if (err instanceof ErroApi && err.campos.indicadorId) setErroIndicador(err.campos.indicadorId);
            else setErro(err instanceof ErroApi ? (Object.values(err.campos)[0] ?? err.message) : "Não foi possível salvar.");
        } finally {
            setEnviando(false);
        }
    };

    return (
        <Dialog visible onHide={onFechar} header={`Editar ${conta.nome}`} className="elev-dialog" style={{ width: "min(520px, 94vw)" }}>
            <form onSubmit={salvar} noValidate>
                {erro && <Message severity="error" text={erro} className="elev-msg-bloco" />}
                <div className="elev-field">
                    <label htmlFor="editar-nome">Nome</label>
                    <InputText
                        id="editar-nome"
                        value={nome}
                        onChange={(e) => {
                            setNome(e.target.value);
                            setErroNome(null);
                        }}
                        autoComplete="off"
                        invalid={!!erroNome}
                        aria-invalid={!!erroNome || undefined}
                        aria-describedby={erroNome ? "editar-nome-erro" : undefined}
                    />
                    {erroNome && (
                        <small id="editar-nome-erro" className="elev-erro-campo">
                            {erroNome}
                        </small>
                    )}
                </div>
                <div className="elev-field">
                    <span id="editar-perfil" className="elev-rotulo">
                        Perfil
                    </span>
                    <SelectButton value={perfil} onChange={(e) => e.value && setPerfil(e.value)} options={OPCOES_PERFIL} aria-labelledby="editar-perfil" className="elev-select" />
                </div>
                {perfil !== "admin" && (
                    <div className="elev-field">
                        <label htmlFor="editar-indicador">{CAMPO_INDICADOR.rotulo}</label>
                        <Dropdown
                            inputId="editar-indicador"
                            value={indicadorId}
                            options={opcoesIndicador}
                            optionLabel="nome"
                            optionValue="id"
                            onChange={(e) => {
                                setIndicadorId(e.value ?? null);
                                setErroIndicador(null);
                            }}
                            placeholder={CAMPO_INDICADOR.placeholder}
                            showClear={CAMPO_INDICADOR.limpar}
                            filter
                            invalid={!!erroIndicador}
                            pt={
                                {
                                    select: { "aria-hidden": true },
                                    input: {
                                        "aria-invalid": !!erroIndicador || undefined,
                                        "aria-describedby": erroIndicador ? "editar-indicador-erro" : undefined,
                                    },
                                } as object
                            }
                        />
                        {erroIndicador && (
                            <small id="editar-indicador-erro" className="elev-erro-campo">
                                {erroIndicador}
                            </small>
                        )}
                    </div>
                )}
                {perfil !== "admin" && (
                    <div className="elev-aceite">
                        <Checkbox inputId="editar-comissao" checked={comissaoLiberada} onChange={(e) => setComissaoLiberada(!!e.checked)} aria-describedby="editar-comissao-ajuda" />
                        <label htmlFor="editar-comissao">
                            Comissão liberada
                            <small id="editar-comissao-ajuda" className="elev-muted" style={{ display: "block" }}>
                                Sem liberar, as comissões desta conta ficam guardadas e não entram no saque. Ao liberar, entram todas, inclusive as que já foram geradas.
                            </small>
                        </label>
                    </div>
                )}
                <div className="elev-botoes">
                    <Button type="button" label="Cancelar" text onClick={onFechar} />
                    <Button type="submit" label="Salvar" icon="pi pi-check" className="elev-btn-light" loading={enviando} />
                </div>
            </form>
        </Dialog>
    );
};
