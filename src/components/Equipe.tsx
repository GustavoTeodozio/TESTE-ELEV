import { type PointerEvent as ReactPointerEvent, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Avatar } from "primereact/avatar";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { InputText } from "primereact/inputtext";
import { Message } from "primereact/message";
import { Skeleton } from "primereact/skeleton";
import { Tag } from "primereact/tag";
import { api, dataBr, ErroApi, reais } from "../api/cliente";
import { type ComissaoConsultor, type LinksConvite, NOME_POSICAO, type NoRede, pctCurto, type Rede } from "../api/tipos";
import { useApi } from "../api/useApi";
import { iniciais } from "./IconRail";
import { KpiCard } from "./KpiCard";
import { Premiacoes } from "./Premiacoes";
import { rolavel } from "./Tabelas";

/** Tela "Meus licenciados" do investidor (perfil único: toda conta indica), com dados da API (o administrador usa a Rede completa, em paginas/AdminRede). */
export const MinhaEquipe = () => {
    const rede = useApi(() => api<Rede>("GET", "/equipe"));
    const comissoes = useApi(() => api<{ itens: ComissaoConsultor[]; totalCicloCentavos: number; liberada: boolean }>("GET", "/equipe/comissoes"));

    if (rede.erro) return <Message severity="error" text={rede.erro} />;
    const e = rede.dados?.estatisticas;

    return (
        <>
            <section aria-label="Indicadores dos licenciados" className="elev-row elev-kpis elev-kpis-visao elev-kpis-equipe">
                <KpiCard
                            label="Comissão do mês"
                            value={comissoes.dados ? reais(comissaoDoMes(comissoes.dados.itens)) : "…"}
                            icon="pi pi-percentage"
                            tone="green"
                            contexto="inicial + residuais"
                        />
                        <KpiCard
                            label="Investidores captados"
                            value={comissoes.dados ? String(comissoes.dados.itens.filter((c) => c.posicao === "captador").length) : "…"}
                            icon="pi pi-user-plus"
                            contexto="aportes por você, direto"
                        />
                <KpiCard label="Pessoas na rede" value={e ? String(e.totalContas) : "…"} icon="pi pi-users" contexto="abaixo de você" />
                <KpiCard label="Geração de licenciados" value={rede.dados ? porGeracao(rede.dados.arvore).join(" · ") : "…"} icon="pi pi-sitemap" contexto="na 1ª, 2ª e 3ª geração" />
            </section>

            <section className="elev-card" aria-labelledby="titulo-rede">
                <div className="elev-card-head">
                    <h2 className="elev-card-title" id="titulo-rede">
                        Minha rede
                    </h2>
                    <span className="elev-muted elev-card-sub">Abra cada geração para ver as pessoas</span>
                </div>
                <p className="elev-muted elev-pastas-resumo">{e ? resumoDaRede(e) : ""}</p>
                {rede.carregando && !rede.dados ? (
                    <Skeleton height="120px" />
                ) : rede.dados && rede.dados.arvore.length > 0 ? (
                    <PastasDeGeracao arvore={rede.dados.arvore} />
                ) : (
                    <p className="elev-vazio">Você ainda não tem indicados. Compartilhe seu link de indicação abaixo.</p>
                )}
                <p className="elev-muted elev-pastas-nota">Você recebe sobre o rendimento da 1ª, 2ª e 3ª geração de licenciados.</p>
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

/** Quantos licenciados há na 1ª, 2ª e 3ª geração (as três que geram comissão); cadastro em análise não conta. */
const porGeracao = (arvore: NoRede[]) => {
    const total = [0, 0, 0];
    const contar = (no: NoRede) => {
        if (no.nivel <= total.length && no.status !== "em_analise") total[no.nivel - 1]++;
        no.filhos.forEach(contar);
    };
    arvore.forEach(contar);
    return total;
};

type Licenciado = { no: NoRede; indicadoPor: string | null };

/** As pessoas da rede separadas por geração (1ª = quem a pessoa indicou). Sempre mostra ao menos as três que geram comissão. */
const separarPorGeracao = (arvore: NoRede[]) => {
    const geracoes: Licenciado[][] = [[], [], []];
    const juntar = (no: NoRede, indicadoPor: string | null) => {
        (geracoes[no.nivel - 1] ??= []).push({ no, indicadoPor });
        no.filhos.forEach((f) => juntar(f, no.nome));
    };
    arvore.forEach((no) => juntar(no, null));
    return geracoes;
};

/** A rede como pastas: cada geração abre e mostra as pessoas dela, com quem indicou cada uma. */
const PastasDeGeracao = ({ arvore }: { arvore: NoRede[] }) => {
    const [abertas, setAbertas] = useState<ReadonlySet<number>>(new Set());
    const alternar = (g: number) =>
        setAbertas((atual) => {
            const novo = new Set(atual);
            if (!novo.delete(g)) novo.add(g);
            return novo;
        });
    return (
        <ul className="elev-pastas" aria-label="Seus licenciados por geração">
            {separarPorGeracao(arvore).map((pessoas, i) => {
                const g = i + 1;
                const aberta = abertas.has(g);
                const emAnalise = pessoas.filter((p) => p.no.status === "em_analise").length;
                const contagem = [plural(pessoas.length - emAnalise, "pessoa", "pessoas"), emAnalise ? `${emAnalise} em análise` : null].filter(Boolean).join(" · ");
                return (
                    <li key={g} className={`elev-pasta${aberta ? " is-aberta" : ""}`}>
                        <button type="button" className="elev-pasta-botao" aria-expanded={aberta} aria-controls={aberta ? `geracao-${g}` : undefined} onClick={() => alternar(g)}>
                            <i className={`pi ${aberta ? "pi-folder-open" : "pi-folder"} elev-pasta-icone`} aria-hidden="true" />
                            <span className="elev-pasta-nome">{g}ª geração</span>
                            <span className="elev-muted elev-pasta-qtd">{contagem}</span>
                            <i className={`pi ${aberta ? "pi-chevron-down" : "pi-chevron-right"}`} aria-hidden="true" />
                        </button>
                        {aberta && (
                            <div id={`geracao-${g}`} className="elev-pasta-dentro">
                                {pessoas.length ? (
                                    <ul aria-label={`Pessoas da ${g}ª geração`}>
                                        {pessoas.map(({ no, indicadoPor }) => (
                                            <li key={no.id} className="elev-pasta-pessoa">
                                                <Avatar label={iniciais(no.nome)} shape="circle" className="elev-no-avatar" aria-hidden="true" />
                                                <span className="elev-pasta-pessoa-texto">
                                                    <strong>{no.nome}</strong>
                                                    <span className="elev-muted">
                                                        {[`indicado por ${indicadoPor ?? "você"}`, no.indicacoesDiretas ? plural(no.indicacoesDiretas, "indicado", "indicados") : null].filter(Boolean).join(" · ")}
                                                    </span>
                                                </span>
                                                <Tag value={STATUS_NO[no.status].rotulo} severity={STATUS_NO[no.status].tag} />
                                            </li>
                                        ))}
                                    </ul>
                                ) : (
                                    <p className="elev-muted elev-pasta-vazia">Ninguém nesta geração ainda.</p>
                                )}
                            </div>
                        )}
                    </li>
                );
            })}
        </ul>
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
 * quem está escolhido (painel de detalhes) e uma linha extra por pessoa.
 */
export type ControleArvore = {
    aberto: (no: NoRede) => boolean;
    alternar: (no: NoRede) => void;
    selecionado: string | null;
    selecionar: (id: string) => void;
    extra?: (no: NoRede) => string | null;
};

/** Pessoa da rede no organograma da Rede completa (administrador). */
export const NoArvore = ({ no, controle }: { no: NoRede; controle: ControleArvore }) => {
    const temFilhos = no.filhos.length > 0;
    const aberto = controle.aberto(no);
    const alternar = () => controle.alternar(no);
    const st = STATUS_NO[no.status];
    const escolhido = controle.selecionado === no.id;
    const linha = [temFilhos ? plural(no.indicacoesDiretas, "indicado", "indicados") : null, controle.extra?.(no) ?? null].filter(Boolean).join(" · ");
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
                <button type="button" className="elev-no-nome elev-no-escolher" aria-pressed={escolhido} onClick={() => controle.selecionar(no.id)}>
                    {no.nome}
                </button>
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

/** Zoom da árvore: de 40% a 150%, em passos de 10%. */
const ZOOM_MIN = 0.4;
const ZOOM_MAX = 1.5;

/**
 * Área do organograma: a árvore se abre para os dois lados embaixo de cada pessoa e pode ficar mais larga que a tela.
 * Ela rola de lado dentro desta área (arrastando com o mouse, com o dedo ou com as setas do teclado), com zoom e
 * "ajustar à tela". Ao abrir, a ELEV fica centralizada.
 */
export const PalcoArvore = ({ children, rotulo }: { children: ReactNode; rotulo: string }) => {
    const palco = useRef<HTMLDivElement>(null);
    const conteudo = useRef<HTMLDivElement>(null);
    const [zoom, setZoom] = useState(1);
    const arraste = useRef<{ x: number; y: number; esq: number; topo: number; moveu: boolean } | null>(null);

    // enquanto a pessoa não mexe na árvore, a raiz (ELEV) fica no meio da área, mesmo quando a árvore
    // muda de largura (dados chegando, "Expandir tudo", busca). Depois que ela arrasta ou usa o zoom, a vista é dela.
    const mexeu = useRef(false);
    const centrarNaRaiz = () => {
        const p = palco.current;
        const raiz = conteudo.current?.querySelector(".elev-rede-raiz");
        if (!p || !raiz) return;
        const r = raiz.getBoundingClientRect();
        const a = p.getBoundingClientRect();
        p.scrollLeft += r.left + r.width / 2 - (a.left + p.clientLeft + p.clientWidth / 2);
    };
    useLayoutEffect(centrarNaRaiz, []);
    useEffect(() => {
        const c = conteudo.current;
        if (!c || typeof ResizeObserver === "undefined") return;
        const obs = new ResizeObserver(() => {
            if (!mexeu.current) centrarNaRaiz();
        });
        obs.observe(c);
        return () => obs.disconnect();
    }, []);

    const mudarZoom = (novo: number) => {
        mexeu.current = true;
        const p = palco.current;
        const z = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(novo * 10) / 10));
        if (!p) return setZoom(z);
        // mantém o meio da área no mesmo ponto da árvore
        const meio = (p.scrollLeft + p.clientWidth / 2) / zoom;
        setZoom(z);
        requestAnimationFrame(() => {
            p.scrollLeft = meio * z - p.clientWidth / 2;
        });
    };
    const ajustar = () => {
        const p = palco.current;
        const c = conteudo.current;
        if (!p || !c) return;
        const larguraReal = c.scrollWidth; // sem zoom
        mudarZoom(Math.min(1, Math.max(ZOOM_MIN, Math.floor(((p.clientWidth - 8) / larguraReal) * 10) / 10)));
    };

    // arrastar com o mouse (no toque a própria rolagem já arrasta); um clique sem arrastar continua sendo clique
    const pressionar = (e: ReactPointerEvent<HTMLDivElement>) => {
        if (e.pointerType !== "mouse" || e.button !== 0) return;
        const p = palco.current!;
        arraste.current = { x: e.clientX, y: e.clientY, esq: p.scrollLeft, topo: p.scrollTop, moveu: false };
    };
    const mover = (e: ReactPointerEvent<HTMLDivElement>) => {
        const a = arraste.current;
        if (!a) return;
        const dx = e.clientX - a.x;
        const dy = e.clientY - a.y;
        if (!a.moveu && Math.abs(dx) + Math.abs(dy) < 5) return;
        if (!a.moveu) palco.current!.setPointerCapture(e.pointerId);
        a.moveu = true;
        mexeu.current = true;
        palco.current!.scrollLeft = a.esq - dx;

    };
    const soltar = (e: ReactPointerEvent<HTMLDivElement>) => {
        const a = arraste.current;
        arraste.current = null;
        if (a?.moveu) {
            palco.current!.releasePointerCapture(e.pointerId);
            // o clique que vem depois de arrastar não abre nem escolhe ninguém
            const bloquear = (ev: MouseEvent) => {
                ev.stopPropagation();
                ev.preventDefault();
            };
            palco.current!.addEventListener("click", bloquear, { capture: true, once: true });
            setTimeout(() => palco.current?.removeEventListener("click", bloquear, { capture: true }), 0);
        }
    };

    return (
        <div className="elev-org tem-raiz is-organograma">
            <div className="elev-org-ferramentas" role="toolbar" aria-label="Zoom da árvore">
                <Button type="button" icon="pi pi-minus" rounded text className="elev-org-zoom" aria-label="Diminuir o zoom" disabled={zoom <= ZOOM_MIN} onClick={() => mudarZoom(zoom - 0.1)} />
                <Button
                    type="button"
                    label={`${Math.round(zoom * 100)}%`}
                    text
                    className="elev-org-zoom-valor"
                    aria-label={`Zoom em ${Math.round(zoom * 100)}%. Voltar para 100%`}
                    onClick={() => mudarZoom(1)}
                />
                <Button type="button" icon="pi pi-plus" rounded text className="elev-org-zoom" aria-label="Aumentar o zoom" disabled={zoom >= ZOOM_MAX} onClick={() => mudarZoom(zoom + 0.1)} />
                <Button type="button" label="Ajustar à tela" icon="pi pi-arrows-h" text className="elev-org-ajustar" onClick={ajustar} />
            </div>
            <div
                className="elev-org-palco"
                ref={palco}
                role="region"
                aria-label={`${rotulo}: arraste para os lados para ver toda a árvore`}
                tabIndex={0}
                onPointerDown={pressionar}
                onTouchStart={() => (mexeu.current = true)}
                onWheel={() => (mexeu.current = true)}
                onKeyDown={() => (mexeu.current = true)}
                onPointerMove={mover}
                onPointerUp={soltar}
                onPointerCancel={soltar}
            >
                <div className="elev-org-conteudo" ref={conteudo} style={{ zoom }}>
                    {children}
                </div>
            </div>
        </div>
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
                    Quem se cadastrar por ele já entra para os seus microfranqueados ELEV e pode investir e indicar também. Envie sempre este link, não o que você recebeu.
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
                <strong>1º ascendente</strong> · 2% uma vez + 15% do rendimento
            </li>
            <li>
                <strong>2º ascendente</strong> · 1% uma vez + 10% do rendimento
            </li>
        </ul>
        <DataTable value={itens} dataKey="aporteId" size="small" responsiveLayout="stack" breakpoint="760px" pt={rolavel("Comissões da rede")} emptyMessage="Nenhum aporte na sua rede ainda.">
            <Column header="Aporte" body={(c: ComissaoConsultor) => <span className="elev-forte">{reais(c.principalCentavos)}</span>} />
            <Column header="Data" body={(c: ComissaoConsultor) => dataBr(c.dataAporte)} />
            <Column header="Executivo" body={(c: ComissaoConsultor) => c.captadorNome} />
            <Column header="Sua posição" body={(c: ComissaoConsultor) => <span className={POSICAO_CLASSE[c.posicao]}>{NOME_POSICAO[c.posicao]}</span>} />
            <Column header="Inicial" align="right" body={(c: ComissaoConsultor) => (c.parcelaInicialCentavos ? `${reais(c.parcelaInicialCentavos)} (${pctCurto(c.taxaUnicaBps)})` : "—")} />
            <Column header="Mensal" align="right" body={(c: ComissaoConsultor) => `${c.meses} × ${reais(c.parcelaMensalCentavos)} (${c.percentualRendimentoBps != null ? `${pctCurto(c.percentualRendimentoBps)} do rendimento` : `${pctCurto(c.taxaMensalBps)} a.m.`})`} />
            <Column header="Total do ciclo" align="right" body={(c: ComissaoConsultor) => <strong className="elev-forte">{reais(c.totalCentavos)}</strong>} />
        </DataTable>
        <p className="elev-muted elev-letra-miuda">Aportes antigos seguem o Modelo A.</p>
    </section>
);
