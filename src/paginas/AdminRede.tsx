import { useMemo, useState } from "react";
import { Avatar } from "primereact/avatar";
import { Button } from "primereact/button";
import { InputText } from "primereact/inputtext";
import { Message } from "primereact/message";
import { Skeleton } from "primereact/skeleton";
import { api, reais } from "../api/cliente";
import { type Aporte, type Conta, type NoRede, type Rede } from "../api/tipos";
import { useApi } from "../api/useApi";
import { type ControleArvore, LegendaRede, NoArvore, resumoDaRede } from "../components/Equipe";
import { iniciais } from "../components/IconRail";
import { KpiCard } from "../components/KpiCard";
import { baixarArquivo } from "../pdf";
import { navegar } from "../rotas";

const chaveMes = (iso: string) => {
    const [a, m] = iso.split("-").map(Number) as [number, number];
    return a * 12 + m - 1;
};

/** Números de cada pessoa da rede: investidores que captou, capital desses aportes e a comissão que cai neste mês. */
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

/** Capital em contratos ativos de cada conta (o que ela mesma investiu). */
const capitalPorConta = (aportes: Aporte[]) => {
    const capital = new Map<string, number>();
    for (const a of aportes) if (a.investidorId && a.status !== "aguardando_pagamento") capital.set(a.investidorId, (capital.get(a.investidorId) ?? 0) + a.principalCentavos);
    return capital;
};
const bate = (nome: string, termo: string) => nome.toLocaleLowerCase("pt-BR").includes(termo);
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** Lista achatada (com quem indicou), para a busca, o painel de detalhes e a exportação. */
type Linha = { no: NoRede; pai: NoRede | null };
const achatar = (nos: NoRede[], pai: NoRede | null = null): Linha[] => nos.flatMap((no) => [{ no, pai }, ...achatar(no.filhos, no)]);

/** Só os ramos que levam a um nome que bate com a busca (quem bate leva junto toda a sua rede). */
const filtrar = (nos: NoRede[], termo: string): NoRede[] =>
    nos.flatMap((no) => {
        if (bate(no.nome, termo)) return [no];
        const filhos = filtrar(no.filhos, termo);
        return filhos.length ? [{ ...no, filhos }] : [];
    });

const useDadosDaRede = () => {
    const rede = useApi(() => api<Rede>("GET", "/equipe"));
    const contas = useApi(() => api<{ itens: Conta[] }>("GET", "/admin/contas"));
    const aportes = useApi(() => api<{ itens: Aporte[] }>("GET", "/aportes"));
    const numeros = useMemo(() => numerosPorConsultor(contas.dados?.itens ?? [], aportes.dados?.itens ?? []), [contas.dados, aportes.dados]);
    const capital = useMemo(() => capitalPorConta(aportes.dados?.itens ?? []), [aportes.dados]);
    return { rede, contas, numeros, capital, arvore: rede.dados?.arvore ?? [] };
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
            const conteudo = csv([["Nome", "Nível", "Indicado por", "Conta", "Indicados diretos", "Investidores captados", "Capital captado (R$)"], ...linhas]);
            baixarArquivo(`rede-elev-${new Date().toISOString().slice(0, 10)}.csv`, new Blob(["﻿" + conteudo], { type: "text/csv;charset=utf-8" }));
        } finally {
            setGerando(false);
        }
    };
    return <Button label="Exportar rede" icon="pi pi-download" outlined className="elev-btn-ouro elev-btn-acao" loading={gerando} onClick={() => void exportar()} />;
};

/** Rede completa (administrador): o mesmo organograma da Minha equipe, com a ELEV no topo e todas as contas. */
export const AdminRede = () => {
    const { rede, contas, numeros, capital, arvore } = useDadosDaRede();
    const [busca, setBusca] = useState("");
    const [abertos, setAbertos] = useState<Set<string> | "todos" | null>(null);
    const [selecionado, setSelecionado] = useState<string | null>(null);

    const termo = busca.trim().toLocaleLowerCase("pt-BR");
    const visiveis = termo ? filtrar(arvore, termo) : arvore;
    const todas = useMemo(() => achatar(arvore), [arvore]);
    const tudoAberto = abertos === "todos";
    // por padrão, o primeiro nível vem aberto (como na Minha equipe); na busca, o caminho até quem bate fica aberto
    const controle: ControleArvore = {
        aberto: (no) => (termo ? !bate(no.nome, termo) : abertos === "todos" || (abertos === null ? no.nivel === 1 : abertos.has(no.id))),
        alternar: (no) =>
            setAbertos((atual) => {
                const base = atual === "todos" ? new Set(todas.map((l) => l.no.id)) : atual === null ? new Set(todas.filter((l) => l.no.nivel === 1).map((l) => l.no.id)) : new Set(atual);
                if (base.has(no.id)) base.delete(no.id);
                else base.add(no.id);
                return base;
            }),
        selecionado: null,
        selecionar: setSelecionado,
        extra: (no) => {
            const c = capital.get(no.id) ?? 0;
            return c ? `${reais(c)} investidos` : null;
        },
    };

    const escolhido = todas.find((l) => l.no.id === (selecionado ?? todas[0]?.no.id));
    controle.selecionado = escolhido?.no.id ?? null;
    const investidores = (contas.dados?.itens ?? []).filter((c) => c.perfil === "usuario" && c.status === "ativo");
    const comCaptador = investidores.filter((c) => c.indicadorId).length;
    const e = rede.dados?.estatisticas;
    const indicam = todas.filter((l) => l.no.perfil === "usuario" && l.no.status === "ativo" && l.no.filhos.length > 0).length;

    if (rede.erro) return <Message severity="error" text={rede.erro} />;

    return (
        <>
            <section aria-label="Indicadores da rede" className="elev-row elev-kpis elev-kpis-visao elev-kpis-rede">
                <KpiCard label="Com indicados" value={rede.dados ? String(indicam) : "…"} icon="pi pi-users" contexto="contas ativas que já indicaram" />
                <KpiCard label="Investidores" value={contas.dados ? String(comCaptador) : "…"} icon="pi pi-user-plus" contexto="com indicador" />
                <KpiCard label="Direto ELEV" value={contas.dados ? String(investidores.length - comCaptador) : "…"} icon="pi pi-building" contexto="investidores sem indicador" />
                <KpiCard label="Profundidade máxima" value={e ? plural(e.profundidade, "nível", "níveis") : "…"} icon="pi pi-sitemap" />
            </section>

            <section className="elev-card" aria-labelledby="titulo-rede">
                <div className="elev-card-head">
                    <h2 className="elev-card-title" id="titulo-rede">
                        Rede completa
                    </h2>
                    <span className="elev-muted elev-card-sub">Clique num nome para ver os números da pessoa</span>
                </div>
                <div className="elev-rede-busca">
                    <span className="elev-rede-busca-campo">
                        <i className="pi pi-search" aria-hidden="true" />
                        <label htmlFor="busca-rede" className="p-hidden-accessible">
                            Buscar pessoa da rede por nome
                        </label>
                        <InputText id="busca-rede" type="search" placeholder="Buscar por nome" value={busca} onChange={(ev) => setBusca(ev.target.value)} />
                    </span>
                    <Button type="button" label={tudoAberto ? "Recolher tudo" : "Expandir tudo"} outlined className="elev-btn-ghost" onClick={() => setAbertos(tudoAberto ? new Set() : "todos")} />
                </div>
                <div className="elev-org tem-raiz is-compacta">
                    <div className="elev-org-conteudo">
                        <div className="elev-rede-raiz">
                            <Avatar icon="pi pi-building" shape="circle" className="elev-avatar-ouro" aria-hidden="true" />
                            <div>
                                <div style={{ fontWeight: 600 }}>ELEV</div>
                                <div className="elev-muted" style={{ fontSize: 13 }}>
                                    {e ? resumoDaRede(e) : "Rede completa"}
                                </div>
                            </div>
                        </div>
                        {rede.carregando && !rede.dados ? (
                            <Skeleton height="160px" />
                        ) : visiveis.length ? (
                            <ul className="elev-arvore" role="tree" aria-label="Rede completa">
                                {visiveis.map((no) => (
                                    <NoArvore key={no.id} no={no} controle={controle} />
                                ))}
                            </ul>
                        ) : (
                            <p className="elev-vazio">{termo ? "Ninguém com esse nome na rede." : "Ninguém na rede ainda."}</p>
                        )}
                    </div>
                </div>
                <LegendaRede>
                    <span className="elev-muted">Quem está no primeiro nível entrou sem indicador (direto ELEV) ou pelo link geral.</span>
                </LegendaRede>
                <p className="elev-sr" aria-live="polite">
                    {termo ? plural(achatar(visiveis).filter((l) => bate(l.no.nome, termo)).length, "pessoa encontrada", "pessoas encontradas") : ""}
                </p>
            </section>

            {escolhido && <DetalheConsultor linha={escolhido} numeros={numeros.get(escolhido.no.id) ?? VAZIO} investido={capital.get(escolhido.no.id) ?? 0} />}
        </>
    );
};

const DetalheConsultor = ({ linha: { no, pai }, numeros, investido }: { linha: Linha; numeros: Numeros; investido: number }) => (
    <section className="elev-card elev-rede-detalhe" aria-labelledby="titulo-detalhe-rede" aria-live="polite">
        <div className="elev-rede-detalhe-topo">
            <Avatar label={iniciais(no.nome)} shape="circle" size="large" className="elev-avatar-ouro" aria-hidden="true" />
            <div>
                <h2 className="elev-card-title" id="titulo-detalhe-rede">
                    {no.nome}
                </h2>
                <p className="elev-muted">
                    {no.perfil === "admin" ? "Admin" : `Nível ${no.nivel}`} · {pai ? `indicado por ${pai.nome}` : "direto ELEV"}
                </p>
            </div>
        </div>
        <dl className="elev-rede-numeros">
            <div>
                <dt>Indicados diretos</dt>
                <dd>{no.indicacoesDiretas}</dd>
            </div>
            <div>
                <dt>Investido (contratos ativos)</dt>
                <dd className="elev-valor-ouro">{reais(investido)}</dd>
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
