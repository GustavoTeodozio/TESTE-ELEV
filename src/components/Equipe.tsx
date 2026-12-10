import { useState } from "react";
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
import { rolavel } from "./Tabelas";
import { Card } from "./ui";

/** Tela "Minha equipe" (consultor) ou "Rede completa" (administrador), com dados da API. */
export const MinhaEquipe = ({ usuario }: { usuario: Usuario }) => {
    const ehAdmin = usuario.perfil === "admin";
    const rede = useApi(() => api<Rede>("GET", "/equipe"));
    const comissoes = useApi(() => (ehAdmin ? Promise.resolve(null) : api<{ itens: ComissaoConsultor[]; totalCicloCentavos: number }>("GET", "/equipe/comissoes")), [ehAdmin]);

    if (rede.erro) return <Message severity="error" text={rede.erro} />;
    const e = rede.dados?.estatisticas;

    return (
        <>
            <section aria-label="Indicadores da equipe" className="elev-row elev-kpis elev-kpis-curtos">
                <KpiCard label={ehAdmin ? "Consultores no topo" : "Indicações diretas"} value={e ? String(e.indicacoesDiretas) : "…"} icon="pi pi-user-plus" contexto={ehAdmin ? "sem indicador" : "no nível 1"} />
                <KpiCard label="Consultores na rede" value={e ? String(e.totalConsultores) : "…"} icon="pi pi-users" tone="green" contexto={ehAdmin ? "no total" : "abaixo de você"} />
                <KpiCard label="Profundidade" value={e ? String(e.profundidade) : "…"} icon="pi pi-sitemap" tone="blue" contexto={e?.profundidade === 1 ? "nível" : "níveis"} />
                {!ehAdmin && (
                    <KpiCard
                        label="Comissões simuladas"
                        value={comissoes.dados ? reais(comissoes.dados.totalCicloCentavos) : "…"}
                        icon="pi pi-percentage"
                        contexto="no ciclo do contrato (simulação)"
                    />
                )}
            </section>

            {!ehAdmin && <LinksDeConvite />}

            <Card title={ehAdmin ? "Rede completa de consultores" : "Sua rede de consultores"}>
                <p className="elev-muted" style={{ marginTop: -6 }}>
                    {ehAdmin
                        ? "Todos os consultores, a partir de quem não tem indicador. Clique em um nome para abrir os indicados."
                        : "O nível é contado a partir de você. Clique em um nome para abrir os indicados."}
                </p>
                {!ehAdmin && (
                    <div className="elev-rede-raiz">
                        <Avatar label={iniciais(usuario.nome)} shape="circle" className="elev-avatar-ouro" aria-hidden="true" />
                        <div>
                            <div style={{ fontWeight: 600 }}>Você</div>
                            <div className="elev-muted" style={{ fontSize: 13 }}>
                                {usuario.nome}
                            </div>
                        </div>
                    </div>
                )}
                {rede.carregando && !rede.dados ? (
                    <Skeleton height="120px" />
                ) : rede.dados && rede.dados.arvore.length > 0 ? (
                    <ul className="elev-arvore" role="tree" aria-label={ehAdmin ? "Rede completa" : "Sua rede"}>
                        {rede.dados.arvore.map((no) => (
                            <NoArvore key={no.id} no={no} />
                        ))}
                    </ul>
                ) : (
                    <p className="elev-vazio">{ehAdmin ? "Nenhum consultor cadastrado ainda." : "Você ainda não tem consultores indicados. Compartilhe seu link de indicação acima."}</p>
                )}
            </Card>

            {!ehAdmin && comissoes.dados && <ComissoesDoConsultor itens={comissoes.dados.itens} />}
        </>
    );
};

const NoArvore = ({ no }: { no: NoRede }) => {
    const [aberto, setAberto] = useState(no.nivel === 1);
    const temFilhos = no.filhos.length > 0;
    return (
        <li role="treeitem" aria-expanded={temFilhos ? aberto : undefined} aria-level={no.nivel} aria-selected={false}>
            <div className="elev-no">
                {temFilhos ? (
                    <button type="button" className="elev-no-alternar" aria-label={`${aberto ? "Fechar" : "Abrir"} indicados de ${no.nome}`} onClick={() => setAberto((v) => !v)}>
                        <i className={`pi ${aberto ? "pi-chevron-down" : "pi-chevron-right"}`} aria-hidden="true" />
                    </button>
                ) : (
                    <span className="elev-no-folha" aria-hidden="true" />
                )}
                <span className="elev-no-nome">{no.nome}</span>
                <Tag value={`Nível ${no.nivel}`} severity="secondary" />
                <Tag value={no.status === "ativo" ? "Ativo" : "Inativo"} severity={no.status === "ativo" ? "success" : "warning"} />
                {temFilhos && <span className="elev-muted elev-no-qtd">{no.indicacoesDiretas === 1 ? "1 indicado" : `${no.indicacoesDiretas} indicados`}</span>}
            </div>
            {temFilhos && aberto && (
                <ul role="group">
                    {no.filhos.map((f) => (
                        <NoArvore key={f.id} no={f} />
                    ))}
                </ul>
            )}
        </li>
    );
};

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
    const linha = (id: "unico", titulo: string, texto: string, link: string | undefined) => (
        <div className="elev-link-convite">
            <div>
                <label htmlFor={`link-${id}`} className="elev-link-titulo">
                    {titulo}
                </label>
                <p className="elev-muted">{texto}</p>
                {links.dados && <p className="elev-muted elev-link-validade">Válido até {dataBr(links.dados.validadeLink)}</p>}
            </div>
            <div className="elev-link-acao">
                <InputText id={`link-${id}`} value={link ?? "Carregando…"} readOnly onFocus={(e) => e.currentTarget.select()} />
                <Button
                    label={copiado === id ? "Copiado" : "Copiar link"}
                    icon={copiado === id ? "pi pi-check" : "pi pi-copy"}
                    className="elev-btn-light"
                    disabled={!link}
                    onClick={() => link && copiar(id, link)}
                />
                <Button
                    icon="pi pi-refresh"
                    outlined
                    className="elev-btn-ghost"
                    aria-label={`Gerar novo link: ${titulo}`}
                    tooltip="Gerar novo link (o atual para de funcionar)"
                    tooltipOptions={{ position: "top" }}
                    loading={renovando === id}
                    disabled={!link}
                    onClick={() => void renovar(id, titulo)}
                />
            </div>
        </div>
    );
    return (
        <Card title="Seu link de indicação">
            {links.erro && <Message severity="error" text={links.erro} />}
            {erro && <Message severity="error" text={erro} />}
            {linha(
                "unico",
                "Link de indicação",
                "Um link só: quem abre escolhe “Quero investir” ou “Quero ser consultor”. Investidor fica com você como consultor captador; consultor entra na sua rede, no nível 1.",
                links.dados?.link,
            )}
            <p className="elev-sr" aria-live="polite">
                {aviso}
            </p>
        </Card>
    );
};

const ComissoesDoConsultor = ({ itens }: { itens: ComissaoConsultor[] }) => (
    <Card title="Comissões simuladas">
        <p className="elev-muted" style={{ marginTop: -6 }}>
            Captador: 5% do aporte uma vez + 20% do rendimento mensal do investidor. Ascendente imediato: 15% do rendimento. 2º ascendente: 10% do rendimento. Aportes
            antigos seguem o Modelo A. Ambiente de simulação: nada é pago.
        </p>
        <DataTable value={itens} dataKey="aporteId" size="small" responsiveLayout="stack" breakpoint="760px" pt={rolavel("Comissões simuladas")} emptyMessage="Nenhum aporte simulado na sua rede ainda.">
            <Column header="Aporte" body={(c: ComissaoConsultor) => <span style={{ color: "var(--elev-text)", fontWeight: 500 }}>{dataBr(c.dataAporte)}</span>} />
            <Column header="Valor" align="right" body={(c: ComissaoConsultor) => reais(c.principalCentavos)} />
            <Column header="Captador" body={(c: ComissaoConsultor) => c.captadorNome} />
            <Column header="Sua posição" body={(c: ComissaoConsultor) => NOME_POSICAO[c.posicao]} />
            <Column header="Inicial" align="right" body={(c: ComissaoConsultor) => (c.parcelaInicialCentavos ? `${reais(c.parcelaInicialCentavos)} (${pctCurto(c.taxaUnicaBps)})` : "—")} />
            <Column header="Mensal" align="right" body={(c: ComissaoConsultor) => `${c.meses} × ${reais(c.parcelaMensalCentavos)} (${c.percentualRendimentoBps != null ? `${pctCurto(c.percentualRendimentoBps)} do rendimento` : `${pctCurto(c.taxaMensalBps)} a.m.`})`} />
            <Column header="Total do ciclo" align="right" body={(c: ComissaoConsultor) => <strong className="elev-pos">{reais(c.totalCentavos)}</strong>} />
        </DataTable>
    </Card>
);
