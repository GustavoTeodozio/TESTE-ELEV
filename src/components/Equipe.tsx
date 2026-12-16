import { type ReactNode, useState } from "react";
import { Avatar } from "primereact/avatar";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { InputText } from "primereact/inputtext";
import { Message } from "primereact/message";
import { Skeleton } from "primereact/skeleton";
import { Tag } from "primereact/tag";
import { api, dataBr, ErroApi, reais } from "../api/cliente";
import { type ComissaoConsultor, type LinksConvite, NOME_POSICAO, type NoRede, pctCurto, type Rede, type Usuario } from "../api/tipos";
import { useApi } from "../api/useApi";
import { iniciais } from "./IconRail";
import { KpiCard } from "./KpiCard";
import { Premiacoes } from "./Premiacoes";
import { rolavel } from "./Tabelas";

/** Tela "Minha equipe" do investidor (perfil único: toda conta indica), com dados da API (o administrador usa a Rede completa, em paginas/AdminRede). */
export const MinhaEquipe = ({ usuario }: { usuario: Usuario }) => {
    const rede = useApi(() => api<Rede>("GET", "/equipe"));
    const comissoes = useApi(() => api<{ itens: ComissaoConsultor[]; totalCicloCentavos: number; liberada: boolean }>("GET", "/equipe/comissoes"));

    if (rede.erro) return <Message severity="error" text={rede.erro} />;
    const e = rede.dados?.estatisticas;

    return (
        <>
            <section aria-label="Indicadores da equipe" className="elev-row elev-kpis elev-kpis-visao elev-kpis-equipe">
                <KpiCard
                            label="Comissão do mês"
                            value={comissoes.dados ? reais(comissaoDoMes(comissoes.dados.itens)) : "…"}
                            icon="pi pi-percentage"
                            tone="green"
                            contexto="inicial + residuais (simulação)"
                        />
                        <KpiCard
                            label="Investidores captados"
                            value={comissoes.dados ? String(comissoes.dados.itens.filter((c) => c.posicao === "captador").length) : "…"}
                            icon="pi pi-user-plus"
                            contexto="aportes por você, direto"
                        />
                <KpiCard label="Pessoas na rede" value={e ? String(e.totalContas) : "…"} icon="pi pi-users" contexto="abaixo de você" />
                <KpiCard label="Profundidade" value={e ? `${e.profundidade} ${e.profundidade === 1 ? "nível" : "níveis"}` : "…"} icon="pi pi-sitemap" contexto="da sua rede" />
            </section>

            <section className="elev-card" aria-labelledby="titulo-rede">
                <div className="elev-card-head">
                    <h2 className="elev-card-title" id="titulo-rede">
                        Minha rede
                    </h2>
                    <span className="elev-muted elev-card-sub">Quem você indicou e quem eles indicaram</span>
                </div>
                <div className="elev-org tem-raiz">
                    <div className="elev-org-conteudo">
                    <div className="elev-rede-raiz">
                        <Avatar label={iniciais(usuario.nome)} shape="circle" className="elev-avatar-ouro" aria-hidden="true" />
                        <div>
                            <div style={{ fontWeight: 600 }}>Você</div>
                            <div className="elev-muted" style={{ fontSize: 13 }}>
                                {e ? resumoDaRede(e) : usuario.nome}
                            </div>
                        </div>
                        <span className="elev-ponto-status is-ativo" aria-hidden="true" />
                    </div>
                {rede.carregando && !rede.dados ? (
                    <Skeleton height="120px" />
                ) : rede.dados && rede.dados.arvore.length > 0 ? (
                    <ul className="elev-arvore" role="tree" aria-label="Sua rede">
                        {rede.dados.arvore.map((no) => (
                            <NoArvore key={no.id} no={no} />
                        ))}
                    </ul>
                ) : (
                    <p className="elev-vazio">Você ainda não tem indicados. Compartilhe seu link de indicação abaixo.</p>
                )}
                    </div>
                </div>
                <LegendaRede>
                    <span className="elev-muted">Você recebe sobre o rendimento de quem está até 2 níveis abaixo.</span>
                </LegendaRede>
            </section>

            <LinksDeConvite />

            <Premiacoes />

            {comissoes.dados && !comissoes.dados.liberada && (
                <Message
                    severity="info"
                    className="elev-aviso-comissao"
                    text="Suas comissões ficam guardadas até a ELEV liberar a sua conta. Depois disso, elas entram no saque, inclusive as que já foram geradas."
                />
            )}
            {comissoes.dados && <ComissoesDoConsultor itens={comissoes.dados.itens} />}
        </>
    );
};

const plural = (n: number, um: string, varios: string) => (n === 1 ? `1 ${um}` : `${n} ${varios}`);

/** "5 pessoas · 1 em análise" (só o que existe). */
export const resumoDaRede = (e: Rede["estatisticas"]) => {
    const partes = [
        e.totalContas && plural(e.totalContas, "pessoa", "pessoas"),
        e.emAnalise && `${e.emAnalise} em análise`,
    ].filter(Boolean);
    return partes.length ? partes.join(" · ") : "Ninguém na rede ainda";
};

const STATUS_NO: Record<NoRede["status"], { rotulo: string; tag: "success" | "warning" | "info"; classe: string }> = {
    ativo: { rotulo: "Ativo", tag: "success", classe: "is-ativo" },
    inativo: { rotulo: "Inativo", tag: "warning", classe: "is-inativo" },
    em_analise: { rotulo: "Em análise", tag: "info", classe: "is-analise" },
};

/**
 * Controle da árvore pelo administrador (Rede completa): quem está aberto (busca, "Expandir tudo"),
 * quem está escolhido (painel de detalhes) e uma linha extra por pessoa. Sem ele, cada nó abre e fecha sozinho.
 */
export type ControleArvore = {
    aberto: (no: NoRede) => boolean;
    alternar: (no: NoRede) => void;
    selecionado: string | null;
    selecionar: (id: string) => void;
    extra?: (no: NoRede) => string | null;
};

/** Pessoa da rede no organograma (o mesmo para o investidor e para o administrador). */
export const NoArvore = ({ no, controle }: { no: NoRede; controle?: ControleArvore }) => {
    const [abertoLocal, setAbertoLocal] = useState(no.nivel === 1);
    const temFilhos = no.filhos.length > 0;
    const aberto = controle ? controle.aberto(no) : abertoLocal;
    const alternar = () => (controle ? controle.alternar(no) : setAbertoLocal((v) => !v));
    const st = STATUS_NO[no.status];
    const escolhido = controle?.selecionado === no.id;
    const linha = [temFilhos ? plural(no.indicacoesDiretas, "indicado", "indicados") : null, controle?.extra?.(no) ?? null].filter(Boolean).join(" · ");
    return (
        <li role="treeitem" aria-expanded={temFilhos ? aberto : undefined} aria-level={no.nivel} aria-selected={escolhido}>
            <div className={`elev-no ${st.classe}${escolhido ? " is-selecionado" : ""}`}>
                {temFilhos ? (
                    <button type="button" className="elev-no-alternar" aria-label={`${aberto ? "Fechar" : "Abrir"} indicados de ${no.nome}`} onClick={alternar}>
                        <i className={`pi ${aberto ? "pi-chevron-down" : "pi-chevron-right"}`} aria-hidden="true" />
                    </button>
                ) : (
                    <span className="elev-no-folha" aria-hidden="true" />
                )}
                <Avatar label={iniciais(no.nome)} shape="circle" className="elev-no-avatar" aria-hidden="true" />
                {controle ? (
                    <button type="button" className="elev-no-nome elev-no-escolher" aria-pressed={escolhido} onClick={() => controle.selecionar(no.id)}>
                        {no.nome}
                    </button>
                ) : (
                    <span className="elev-no-nome">{no.nome}</span>
                )}
                <span className="elev-no-meta">
                    <Tag value={no.perfil === "admin" ? "Admin" : `Nível ${no.nivel}`} severity="secondary" />
                    <Tag value={st.rotulo} severity={st.tag} />
                </span>
                {linha && <span className="elev-muted elev-no-qtd">{linha}</span>}
                <span className={`elev-ponto-status${no.status === "inativo" ? "" : ` ${st.classe}`}`} aria-hidden="true" />
            </div>
            {temFilhos && aberto && (
                <ul role="group">
                    {no.filhos.map((f) => (
                        <NoArvore key={f.id} no={f} controle={controle} />
                    ))}
                </ul>
            )}
        </li>
    );
};

/** Legenda dos pontos de status, embaixo da árvore. */
export const LegendaRede = ({ children }: { children?: ReactNode }) => (
    <p className="elev-legenda-rede">
        <span className="elev-ponto-status is-ativo" aria-hidden="true" /> Conta ativa
        <span className="elev-ponto-status" aria-hidden="true" /> Inativa
        <span className="elev-ponto-status is-analise" aria-hidden="true" /> Cadastro em análise
        {children}
    </p>
);

const LinksDeConvite = () => {
    const links = useApi(() => api<LinksConvite>("GET", "/equipe/links"));
    const [copiado, setCopiado] = useState<string | null>(null);
    const [aviso, setAviso] = useState("");
    const [renovando, setRenovando] = useState<string | null>(null);
    const [erro, setErro] = useState<string | null>(null);
    const copiar = async (rotulo: string, link: string) => {
        try {
            await navigator.clipboard.writeText(link);
        } catch {
            // sem permissão de área de transferência: seleciona o texto para copiar à mão
            (document.getElementById(`link-${rotulo}`) as HTMLInputElement | null)?.select();
        }
        setCopiado(rotulo);
        setAviso("Link copiado para a área de transferência.");
        setTimeout(() => setCopiado((c) => (c === rotulo ? null : c)), 2500);
    };
    const renovar = async (tipo: "unico", titulo: string) => {
        if (!window.confirm(`Gerar um novo link para “${titulo}”? O link atual para de funcionar na hora.`)) return;
        setRenovando(tipo);
        setErro(null);
        try {
            await api("POST", `/equipe/links/${tipo}/renovar`);
            await links.recarregar();
            setAviso(`Novo link de “${titulo}” gerado. O anterior não funciona mais.`);
        } catch (e) {
            setErro(e instanceof ErroApi ? e.message : "Não foi possível gerar o novo link.");
        } finally {
            setRenovando(null);
        }
    };
    const link = links.dados?.link;
    const whatsapp = link ? `https://wa.me/?text=${encodeURIComponent(`Faça seu cadastro na ELEV pelo meu link: ${link}`)}` : undefined;
    return (
        <section className="elev-card elev-card-link" aria-labelledby="titulo-link">
            <div className="elev-card-link-texto">
                <p className="elev-novo-aporte-eyebrow elev-eyebrow-ouro">Seu link de indicação</p>
                <h2 className="elev-card-title" id="titulo-link">
                    Compartilhe e ganhe
                </h2>
                <p className="elev-muted">
                    Quem se cadastrar por ele já entra na sua rede e pode investir e indicar também.
                </p>
                {links.dados && <p className="elev-muted elev-link-validade">Válido até {dataBr(links.dados.validadeLink)}</p>}
                {links.erro && <Message severity="error" text={links.erro} />}
                {erro && <Message severity="error" text={erro} />}
            </div>
            <div className="elev-card-link-acoes">
                <div className="elev-link-campo">
                    <label htmlFor="link-unico" className="p-hidden-accessible">
                        Link de indicação
                    </label>
                    <InputText id="link-unico" value={link ?? "Carregando…"} readOnly onFocus={(e) => e.currentTarget.select()} />
                    <Button
                        label={copiado === "unico" ? "Copiado" : "Copiar link"}
                        icon={copiado === "unico" ? "pi pi-check" : undefined}
                        className="elev-btn-copiar"
                        disabled={!link}
                        onClick={() => link && copiar("unico", link)}
                    />
                </div>
                <div className="elev-link-botoes">
                    <a className={`elev-btn-link${whatsapp ? "" : " is-desativado"}`} href={whatsapp} target="_blank" rel="noopener noreferrer" aria-disabled={!whatsapp}>
                        <i className="pi pi-whatsapp" aria-hidden="true" /> Enviar no WhatsApp
                    </a>
                    <Button
                        label="Gerar novo link"
                        outlined
                        className="elev-btn-ghost"
                        aria-label="Gerar novo link: Link de indicação"
                        loading={renovando === "unico"}
                        disabled={!link}
                        onClick={() => void renovar("unico", "Link de indicação")}
                    />
                </div>
            </div>
            <p className="elev-sr" aria-live="polite">
                {aviso}
            </p>
        </section>
    );
};

/** Comissão que cai no mês corrente: a parcela inicial (aporte do mês) e a mensal dos contratos em curso. */
const comissaoDoMes = (itens: ComissaoConsultor[], hoje = new Date()) => {
    const mes = hoje.getFullYear() * 12 + hoje.getMonth();
    const chave = (iso: string) => {
        const [a, m] = iso.split("-").map(Number) as [number, number];
        return a * 12 + m - 1;
    };
    return itens.reduce((s, c) => {
        const ini = chave(c.dataAporte);
        return s + (ini === mes ? c.parcelaInicialCentavos : 0) + (mes > ini && mes <= chave(c.vencimento) ? c.parcelaMensalCentavos : 0);
    }, 0);
};

const POSICAO_CLASSE: Record<ComissaoConsultor["posicao"], string> = { captador: "elev-valor-ganho", ascendente_1: "elev-valor-ouro", ascendente_2: "elev-forte" };

const ComissoesDoConsultor = ({ itens }: { itens: ComissaoConsultor[] }) => (
    <section className="elev-card" aria-labelledby="titulo-comissoes">
        <div className="elev-card-head">
            <h2 className="elev-card-title" id="titulo-comissoes">
                Minhas comissões
            </h2>
            <span className="elev-muted elev-card-sub">Sobre o rendimento de 3% ao mês do investidor, por 12 meses</span>
        </div>
        <ul className="elev-selos-posicao" aria-label="Regras por posição">
            <li className="is-captador">
                <strong>Executivo</strong> · 5% uma vez + 20% do rendimento
            </li>
            <li className="is-asc1">
                <strong>1º ascendente</strong> · 15% do rendimento
            </li>
            <li>
                <strong>2º ascendente</strong> · 10% do rendimento
            </li>
        </ul>
        <DataTable value={itens} dataKey="aporteId" size="small" responsiveLayout="stack" breakpoint="760px" pt={rolavel("Comissões simuladas")} emptyMessage="Nenhum aporte simulado na sua rede ainda.">
            <Column header="Aporte" body={(c: ComissaoConsultor) => <span className="elev-forte">{reais(c.principalCentavos)}</span>} />
            <Column header="Data" body={(c: ComissaoConsultor) => dataBr(c.dataAporte)} />
            <Column header="Executivo" body={(c: ComissaoConsultor) => c.captadorNome} />
            <Column header="Sua posição" body={(c: ComissaoConsultor) => <span className={POSICAO_CLASSE[c.posicao]}>{NOME_POSICAO[c.posicao]}</span>} />
            <Column header="Inicial" align="right" body={(c: ComissaoConsultor) => (c.parcelaInicialCentavos ? `${reais(c.parcelaInicialCentavos)} (${pctCurto(c.taxaUnicaBps)})` : "—")} />
            <Column header="Mensal" align="right" body={(c: ComissaoConsultor) => `${c.meses} × ${reais(c.parcelaMensalCentavos)} (${c.percentualRendimentoBps != null ? `${pctCurto(c.percentualRendimentoBps)} do rendimento` : `${pctCurto(c.taxaMensalBps)} a.m.`})`} />
            <Column header="Total do ciclo" align="right" body={(c: ComissaoConsultor) => <strong className="elev-forte">{reais(c.totalCentavos)}</strong>} />
        </DataTable>
        <p className="elev-muted elev-letra-miuda">Aportes antigos seguem o Modelo A. Ambiente de simulação: nada é pago.</p>
    </section>
);
