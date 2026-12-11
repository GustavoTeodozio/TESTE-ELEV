import { useMemo, useState } from "react";
import { Avatar } from "primereact/avatar";
import { Button } from "primereact/button";
import { InputText } from "primereact/inputtext";
import { Message } from "primereact/message";
import { Skeleton } from "primereact/skeleton";
import { api, reais } from "../api/cliente";
import { type Aporte, type Conta, type NoRede, type Rede } from "../api/tipos";
import { useApi } from "../api/useApi";
import { iniciais } from "../components/IconRail";
import { KpiCard } from "../components/KpiCard";
import { baixarArquivo } from "../pdf";
import { navegar } from "../rotas";

const chaveMes = (iso: string) => {
    const [a, m] = iso.split("-").map(Number) as [number, number];
    return a * 12 + m - 1;
};

/** Números de cada consultor: investidores que captou, capital desses aportes e a comissão que cai neste mês. */
type Numeros = { investidores: number; capital: number; comissaoMes: number };

const numerosPorConsultor = (contas: Conta[], aportes: Aporte[], hoje = new Date()) => {
    const mes = hoje.getFullYear() * 12 + hoje.getMonth();
    const mapa = new Map<string, Numeros>();
    const de = (id: string) => {
        let n = mapa.get(id);
        if (!n) mapa.set(id, (n = { investidores: 0, capital: 0, comissaoMes: 0 }));
        return n;
    };
    for (const c of contas) if (c.perfil === "usuario" && c.status === "ativo" && c.indicadorId) de(c.indicadorId).investidores++;
    for (const a of aportes) {
        const ini = chaveMes(a.dataAporte);
        for (const c of a.comissoes ?? []) {
            const n = de(c.beneficiarioId);
            if (c.posicao === "captador") n.capital += a.principalCentavos;
            if (ini === mes) n.comissaoMes += c.parcelaInicialCentavos;
            if (mes > ini && mes - ini <= a.prazoMeses) n.comissaoMes += c.parcelasMensaisCentavos[mes - ini - 1] ?? 0;
        }
    }
    return mapa;
};

const VAZIO: Numeros = { investidores: 0, capital: 0, comissaoMes: 0 };
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** Lista achatada (com quem indicou), para a busca, o painel de detalhes e a exportação. */
type Linha = { no: NoRede; pai: NoRede | null };
const achatar = (nos: NoRede[], pai: NoRede | null = null): Linha[] => nos.flatMap((no) => [{ no, pai }, ...achatar(no.filhos, no)]);

/** Só os ramos que levam a um nome que bate com a busca. */
const filtrar = (nos: NoRede[], termo: string): NoRede[] =>
    nos.flatMap((no) => {
        const filhos = filtrar(no.filhos, termo);
        return no.nome.toLocaleLowerCase("pt-BR").includes(termo) || filhos.length ? [{ ...no, filhos }] : [];
    });

const useDadosDaRede = () => {
    const rede = useApi(() => api<Rede>("GET", "/equipe"));
    const contas = useApi(() => api<{ itens: Conta[] }>("GET", "/admin/contas"));
    const aportes = useApi(() => api<{ itens: Aporte[] }>("GET", "/aportes"));
    const numeros = useMemo(() => numerosPorConsultor(contas.dados?.itens ?? [], aportes.dados?.itens ?? []), [contas.dados, aportes.dados]);
    return { rede, contas, aportes, numeros };
};

const csv = (linhas: (string | number)[][]) => linhas.map((l) => l.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(";")).join("\r\n");

/** Botão do cabeçalho: baixa a rede inteira em CSV (abre no Excel). */
export const BotaoExportarRede = () => {
    const [gerando, setGerando] = useState(false);
    const exportar = async () => {
        setGerando(true);
        try {
            const [rede, contas, aportes] = await Promise.all([
                api<Rede>("GET", "/equipe"),
                api<{ itens: Conta[] }>("GET", "/admin/contas"),
                api<{ itens: Aporte[] }>("GET", "/aportes"),
            ]);
            const numeros = numerosPorConsultor(contas.itens, aportes.itens);
            const linhas = achatar(rede.arvore).map(({ no, pai }) => {
                const n = numeros.get(no.id) ?? VAZIO;
                return [no.nome, no.nivel, pai?.nome ?? "—", no.status === "ativo" ? "Ativa" : "Inativa", no.indicacoesDiretas, n.investidores, (n.capital / 100).toFixed(2).replace(".", ",")];
            });
            const conteudo = csv([["Consultor", "Nível", "Indicado por", "Conta", "Consultores diretos", "Investidores captados", "Capital captado (R$)"], ...linhas]);
            baixarArquivo(`rede-elev-${new Date().toISOString().slice(0, 10)}.csv`, new Blob(["﻿" + conteudo], { type: "text/csv;charset=utf-8" }));
        } finally {
            setGerando(false);
        }
    };
    return <Button label="Exportar rede" icon="pi pi-download" outlined className="elev-btn-ouro elev-btn-acao" loading={gerando} onClick={() => void exportar()} />;
};

/** Rede completa (administrador): todos os consultores, quem indicou quem e os números de cada um. */
export const AdminRede = () => {
    const { rede, contas, numeros } = useDadosDaRede();
    const [busca, setBusca] = useState("");
    const [abertos, setAbertos] = useState<Set<string> | "todos" | null>(null);
    const [selecionado, setSelecionado] = useState<string | null>(null);

    const arvore = rede.dados?.arvore ?? [];
    const termo = busca.trim().toLocaleLowerCase("pt-BR");
    const visiveis = termo ? filtrar(arvore, termo) : arvore;
    const todas = useMemo(() => achatar(arvore), [arvore]);
    // por padrão, o primeiro nível vem aberto; na busca, tudo que sobrou fica aberto
    const estaAberto = (no: NoRede) => !!termo || abertos === "todos" || (abertos === null ? no.nivel === 1 : abertos.has(no.id));
    const alternar = (no: NoRede) =>
        setAbertos((atual) => {
            const base = atual === "todos" ? new Set(todas.map((l) => l.no.id)) : atual === null ? new Set(todas.filter((l) => l.no.nivel === 1).map((l) => l.no.id)) : new Set(atual);
            if (base.has(no.id)) base.delete(no.id);
            else base.add(no.id);
            return base;
        });
    const tudoAberto = abertos === "todos";

    const escolhido = todas.find((l) => l.no.id === (selecionado ?? todas[0]?.no.id));
    const investidores = (contas.dados?.itens ?? []).filter((c) => c.perfil === "usuario" && c.status === "ativo");
    const comCaptador = investidores.filter((c) => c.indicadorId).length;
    const e = rede.dados?.estatisticas;
    const ativos = todas.filter((l) => l.no.status === "ativo").length;

    if (rede.erro) return <Message severity="error" text={rede.erro} />;

    return (
        <>
            <section aria-label="Indicadores da rede" className="elev-row elev-kpis elev-kpis-visao elev-kpis-rede">
                <KpiCard label="Consultores" value={rede.dados ? String(ativos) : "…"} icon="pi pi-users" contexto="ativos na rede" />
                <KpiCard label="Investidores" value={contas.dados ? String(comCaptador) : "…"} icon="pi pi-user-plus" contexto="com captador" />
                <KpiCard label="Direto ELEV" value={contas.dados ? String(investidores.length - comCaptador) : "…"} icon="pi pi-building" contexto="investidores sem consultor" />
                <KpiCard label="Profundidade máxima" value={e ? plural(e.profundidade, "nível", "níveis") : "…"} icon="pi pi-sitemap" />
            </section>

            <div className="elev-row elev-rede-linha">
                <section className="elev-card" aria-labelledby="titulo-rede">
                    <div className="elev-card-head">
                        <h2 className="elev-card-title" id="titulo-rede">
                            Rede completa
                        </h2>
                        <span className="elev-muted elev-card-sub">Começa nos consultores do topo</span>
                    </div>
                    <div className="elev-rede-busca">
                        <span className="elev-rede-busca-campo">
                            <i className="pi pi-search" aria-hidden="true" />
                            <label htmlFor="busca-rede" className="p-hidden-accessible">
                                Buscar consultor por nome
                            </label>
                            <InputText id="busca-rede" type="search" placeholder="Buscar consultor por nome" value={busca} onChange={(ev) => setBusca(ev.target.value)} />
                        </span>
                        <Button
                            type="button"
                            label={tudoAberto ? "Recolher tudo" : "Expandir tudo"}
                            outlined
                            className="elev-btn-ghost"
                            onClick={() => setAbertos(tudoAberto ? new Set() : "todos")}
                        />
                    </div>
                    {rede.carregando && !rede.dados ? (
                        <Skeleton height="160px" />
                    ) : visiveis.length ? (
                        <ul className="elev-rede-lista" role="tree" aria-label="Rede completa">
                            {visiveis.map((no) => (
                                <ItemRede key={no.id} no={no} numeros={numeros} aberto={estaAberto} onAlternar={alternar} selecionado={escolhido?.no.id ?? null} onSelecionar={setSelecionado} />
                            ))}
                        </ul>
                    ) : (
                        <p className="elev-vazio">{termo ? "Nenhum consultor com esse nome." : "Nenhum consultor cadastrado ainda."}</p>
                    )}
                    <p className="elev-sr" aria-live="polite">
                        {termo ? plural(achatar(visiveis).length, "consultor encontrado", "consultores encontrados") : ""}
                    </p>
                </section>

                {escolhido && <DetalheConsultor linha={escolhido} numeros={numeros.get(escolhido.no.id) ?? VAZIO} />}
            </div>
        </>
    );
};

const ItemRede = ({
    no,
    numeros,
    aberto,
    onAlternar,
    selecionado,
    onSelecionar,
}: {
    no: NoRede;
    numeros: Map<string, Numeros>;
    aberto: (no: NoRede) => boolean;
    onAlternar: (no: NoRede) => void;
    selecionado: string | null;
    onSelecionar: (id: string) => void;
}) => {
    const temFilhos = no.filhos.length > 0;
    const abre = temFilhos && aberto(no);
    const n = numeros.get(no.id) ?? VAZIO;
    const meta = [`Nível ${no.nivel}`, no.indicacoesDiretas ? plural(no.indicacoesDiretas, "consultor", "consultores") : null, plural(n.investidores, "investidor", "investidores")]
        .filter(Boolean)
        .join(" · ");
    const ativo = selecionado === no.id;
    return (
        <li role="treeitem" aria-expanded={temFilhos ? abre : undefined} aria-level={no.nivel} aria-selected={ativo}>
            <div className={`elev-rede-item${ativo ? " is-selecionado" : ""}`}>
                {temFilhos ? (
                    <button type="button" className="elev-no-alternar" aria-label={`${abre ? "Fechar" : "Abrir"} indicados de ${no.nome}`} onClick={() => onAlternar(no)}>
                        <i className={`pi ${abre ? "pi-chevron-down" : "pi-chevron-right"}`} aria-hidden="true" />
                    </button>
                ) : (
                    <span className="elev-no-folha" aria-hidden="true" />
                )}
                <button type="button" className="elev-rede-escolher" aria-pressed={ativo} onClick={() => onSelecionar(no.id)}>
                    <Avatar label={iniciais(no.nome)} shape="circle" className="elev-no-avatar" aria-hidden="true" />
                    <span className="elev-rede-texto">
                        <span className="elev-forte">{no.nome}</span>
                        <span className="elev-muted">{meta}</span>
                    </span>
                </button>
                <span className={`elev-ponto-status${no.status === "ativo" ? " is-ativo" : ""}`} aria-hidden="true" />
                <span className="p-hidden-accessible">{no.status === "ativo" ? "Conta ativa" : "Conta inativa"}</span>
            </div>
            {abre && (
                <ul role="group">
                    {no.filhos.map((f) => (
                        <ItemRede key={f.id} no={f} numeros={numeros} aberto={aberto} onAlternar={onAlternar} selecionado={selecionado} onSelecionar={onSelecionar} />
                    ))}
                </ul>
            )}
        </li>
    );
};

const DetalheConsultor = ({ linha: { no, pai }, numeros }: { linha: Linha; numeros: Numeros }) => (
    <section className="elev-card elev-rede-detalhe" aria-labelledby="titulo-detalhe-rede" aria-live="polite">
        <div className="elev-rede-detalhe-topo">
            <Avatar label={iniciais(no.nome)} shape="circle" size="large" className="elev-avatar-ouro" aria-hidden="true" />
            <div>
                <h2 className="elev-card-title" id="titulo-detalhe-rede">
                    {no.nome}
                </h2>
                <p className="elev-muted">
                    Nível {no.nivel} · {pai ? `indicado por ${pai.nome}` : "no topo da rede"}
                </p>
            </div>
        </div>
        <dl className="elev-rede-numeros">
            <div>
                <dt>Consultores diretos</dt>
                <dd>{no.indicacoesDiretas}</dd>
            </div>
            <div>
                <dt>Investidores captados</dt>
                <dd>{numeros.investidores}</dd>
            </div>
            <div>
                <dt>Capital captado</dt>
                <dd className="elev-valor-ouro">{reais(numeros.capital)}</dd>
            </div>
            <div>
                <dt>Comissão do mês</dt>
                <dd className="elev-valor-ganho">{reais(numeros.comissaoMes)}</dd>
            </div>
            <div>
                <dt>Conta</dt>
                <dd className={no.status === "ativo" ? "elev-valor-ganho" : "elev-muted"}>{no.status === "ativo" ? "Ativa" : "Inativa"}</dd>
            </div>
        </dl>
        <div className="elev-rede-detalhe-botoes">
            <Button type="button" label="Ver cadastro" outlined className="elev-btn-ghost" onClick={() => navegar("/admin/cadastros")} />
            <Button type="button" label="Ver comissões" outlined className="elev-btn-ouro" onClick={() => navegar("/admin/comissoes")} />
        </div>
    </section>
);
