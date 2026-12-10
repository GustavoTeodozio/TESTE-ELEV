import { useEffect, useState } from "react";
import type { Usuario } from "./api/tipos";
import { Button } from "primereact/button";
import { Sidebar } from "primereact/sidebar";
import type { Fonte } from "./assistente";
import { AlocacaoCard } from "./components/AlocacaoCard";
import { AportesCard } from "./components/Aportes";
import { Assistente, type PerguntaExterna } from "./components/Assistente";
import { BottomNav } from "./components/BottomNav";
import { MinhaEquipe } from "./components/Equipe";
import { FechamentoMensal } from "./components/Fechamento";
import { IconRail } from "./components/IconRail";
import { KpiRow } from "./components/KpiCard";
import { PageHeader } from "./components/PageHeader";
import { PatrimonioChart } from "./components/PatrimonioChart";
import { RentabilidadeLotes } from "./components/RentabilidadeLotes";
import { Premiacoes } from "./components/Premiacoes";
import { Simulador } from "./components/Simulador";
import { ExtratoTable, OperacoesTable } from "./components/Tabelas";
import { inicioDoMes, PeriodToolbar } from "./components/Toolbar";
import { Card } from "./components/ui";
import { useAportesDoPainel } from "./carteira";
import { AVISO_LEGAL } from "./data";
import { EXEMPLOS_ASSISTENTE } from "./assistente";
import { caminhoDe, inicioDoPerfil, type PageId, paginaDoCaminho, podeVer } from "./navegacao";
import { AdminCadastros } from "./paginas/AdminCadastros";
import { AdminComissoes } from "./paginas/AdminComissoes";
import { navegar, useCaminho } from "./rotas";

const titulos: Record<PageId, { title: string; description: string }> = {
    overview: { title: "Visão geral", description: "Acompanhe patrimônio, alocação da carteira e movimentações recentes." },
    investimentos: { title: "Meus investimentos", description: "Seu aporte e as operações da carteira coletiva." },
    rentabilidade: { title: "Rentabilidade", description: "Como seu patrimônio evoluiu e quanto rende cada lote da carteira." },
    assistente: { title: "Assistente", description: "Pergunte sobre a operação, veja o fechamento de cada mês e simule cenários (dados de demonstração)." },
    equipe: { title: "Minha equipe", description: "Suas indicações, a rede abaixo de você e os links de convite." },
    cadastros: { title: "Cadastros", description: "Analise solicitações por convite, crie contas e ajuste perfis e indicadores." },
    comissoes: { title: "Comissões", description: "Simule aportes e veja a distribuição do Modelo A revisado por beneficiário." },
    simulador: { title: "Simulador", description: "Projete cenários hipotéticos de aporte." },
    extratos: { title: "Extratos", description: "Movimentações registradas na sua conta." },
};

const PAGINAS_INVESTIDOR: PageId[] = ["overview", "investimentos", "rentabilidade", "assistente", "extratos"];

export default function App({ usuario, onSair }: { usuario: Usuario; onSair: () => void }) {
    const { caminho } = useCaminho();
    const page = paginaDoCaminho(caminho);
    const setPage = (p: PageId) => navegar(caminhoDe(p));
    // "/" é a visão geral do investidor/consultor; o administrador começa em Cadastros
    useEffect(() => {
        if (caminho === "/" && !podeVer(usuario.perfil, "overview")) navegar(inicioDoPerfil(usuario.perfil), { substituir: true });
    }, [caminho, usuario.perfil]);
    const [pedidoAporte, setPedidoAporte] = useState(false);
    const novoAporte = () => {
        setPage("investimentos");
        setPedidoAporte(true);
    };

    // assistente "Me explica minha carteira" + fechamento mensal
    const [painel, setPainel] = useState(false);
    const [pergunta, setPergunta] = useState<PerguntaExterna | null>(null);
    const [mesFechamento, setMesFechamento] = useState(5);
    const [destaque, setDestaque] = useState<string | null>(null);
    // aportes que alimentam gráfico e alocação: os reais do investidor; exemplo para admin e consultor
    const painelAportes = useAportesDoPainel(usuario.perfil);
    const capitalAportado = painelAportes.aportes.reduce((s, a) => s + a.principalCentavos, 0) / 100;
    // período do painel: sempre um mês; por padrão, o mês do aporte mais recente (ou o mês atual, sem aportes)
    const [mesEscolhido, setMesEscolhido] = useState<Date | null>(null);
    const ultimoAporte = painelAportes.aportes.map((a) => a.dataAporte).sort().at(-1);
    const mesPadrao = ultimoAporte ? inicioDoMes(new Date(`${ultimoAporte}T12:00:00`)) : inicioDoMes(new Date());
    const mesExibido = mesEscolhido ?? mesPadrao;
    const abrirFonte = (f: Fonte) => {
        setPainel(false);
        setPage("assistente");
        setMesFechamento(f.mes);
        setDestaque(f.id);
    };
    const trocarPagina = (p: PageId) => {
        setDestaque(null);
        setPage(p);
    };
    const botaoExplica = <Button label="Me explica" icon="pi pi-sparkles" size="small" outlined className="elev-btn-ghost" onClick={() => setPainel(true)} />;

    return (
        <div className="elev-shell">
            <IconRail page={page ?? "overview"} onChange={trocarPagina} usuario={usuario} onSair={onSair} />
            <BottomNav page={page ?? "overview"} onChange={trocarPagina} usuario={usuario} onSair={onSair} />
            <main className="elev-main">
                <p className="elev-faixa-simulacao" role="note">
                    <i className="pi pi-info-circle" aria-hidden="true" /> Modo simulação: captação, pagamentos e saques reais estão desativados.
                </p>
                {!page || !podeVer(usuario.perfil, page) ? (
                    caminho !== "/" && <SemAcesso existe={!!page} inicio={inicioDoPerfil(usuario.perfil)} />
                ) : (
                <>
                <PageHeader eyebrow="ELEV Investing" {...titulos[page]} title={page === "equipe" && usuario.perfil === "admin" ? "Rede completa" : titulos[page].title} />
                {usuario.perfil === "admin" && PAGINAS_INVESTIDOR.includes(page) && (
                    <p className="elev-aviso-previa" role="note">
                        <i className="pi pi-eye" aria-hidden="true" /> Você está vendo a área do investidor como ela aparece para investidores e consultores, com dados de exemplo.
                    </p>
                )}

                {(page === "overview" || page === "rentabilidade") && <PeriodToolbar onNovoAporte={usuario.perfil === "usuario" ? novoAporte : undefined} mes={mesExibido} onMes={setMesEscolhido} />}

                {page === "overview" && (
                    <>
                        <KpiRow aportes={painelAportes.aportes} />
                        <div className="elev-row elev-split">
                            <PatrimonioChart aportes={painelAportes.aportes} exemplo={painelAportes.exemplo} carregando={painelAportes.carregando} mes={mesExibido} actions={botaoExplica} />
                            <AlocacaoCard total={capitalAportado} onVerExtrato={() => trocarPagina("extratos")} />
                        </div>
                        <Premiacoes />
                        <ExtratoTable rows={3} />
                    </>
                )}

                {page === "investimentos" && (
                    <>
                        <KpiRow aportes={painelAportes.aportes} />
                        {usuario.perfil === "usuario" && <AportesCard pedidoAbrir={pedidoAporte} onPedidoAtendido={() => setPedidoAporte(false)} />}
                        <OperacoesTable />
                        <Card title="Meu aporte">
                            <p style={{ margin: 0 }}>01/06/2026 • R$ 20.000,00 • Capital coletivo</p>
                            <p className="elev-muted" style={{ margin: "6px 0 0" }}>
                                Contrato de 12 meses: vencimento em 01/06/2027, com restituição do principal. Saída antecipada sujeita a contrato e liquidez.
                            </p>
                        </Card>
                    </>
                )}

                {page === "rentabilidade" && (
                    <>
                        <KpiRow aportes={painelAportes.aportes} />
                        <PatrimonioChart aportes={painelAportes.aportes} exemplo={painelAportes.exemplo} carregando={painelAportes.carregando} mes={mesExibido} />
                        <RentabilidadeLotes aportes={painelAportes.aportes} />
                    </>
                )}

                {page === "assistente" && (
                    <div className="elev-assistente-layout">
                        <section className="elev-card elev-assistente-pagina" aria-labelledby="titulo-assistente-pagina">
                            <div className="elev-card-head">
                                <h2 className="elev-card-title" id="titulo-assistente-pagina">
                                    <i className="pi pi-sparkles" aria-hidden="true" style={{ color: "var(--elev-gold)", marginRight: 8 }} />
                                    Me explica minha carteira
                                </h2>
                            </div>
                            <Assistente pergunta={pergunta} onPerguntaAtendida={() => setPergunta(null)} onAbrirFonte={abrirFonte} />
                        </section>
                        <aside className="elev-card elev-assistente-guia" aria-labelledby="titulo-guia">
                            <h2 className="elev-card-title" id="titulo-guia">
                                O que posso responder
                            </h2>
                            {EXEMPLOS_ASSISTENTE.map((g) => (
                                <div key={g.grupo} className="elev-guia-grupo">
                                    <h3 className="elev-sub">
                                        <i className={g.icone} aria-hidden="true" /> {g.grupo}
                                    </h3>
                                    {g.perguntas.map((q) => (
                                        <button key={q} type="button" className="elev-chip" onClick={() => setPergunta((p) => ({ texto: q, n: (p?.n ?? 0) + 1 }))}>
                                            {q}
                                        </button>
                                    ))}
                                </div>
                            ))}
                            <p className="elev-muted" style={{ fontSize: 12.5, margin: "16px 0 0", lineHeight: 1.5 }}>
                                As respostas usam só os lançamentos, comunicados e a frota da carteira (dados fictícios). As fontes de cada resposta abrem o fechamento do mês.
                            </p>
                        </aside>
                    </div>
                )}
                {page === "assistente" && (
                    <FechamentoMensal
                        mes={mesFechamento}
                        onMes={(m) => {
                            setDestaque(null);
                            setMesFechamento(m);
                        }}
                        destaque={destaque}
                    />
                )}

                {page === "equipe" && <MinhaEquipe usuario={usuario} />}

                {page === "cadastros" && <AdminCadastros usuario={usuario} />}

                {page === "comissoes" && <AdminComissoes />}

                {page === "simulador" && <Simulador />}

                {page === "extratos" && <ExtratoTable rows={10} title="Extrato demonstrativo" />}

                </>
                )}

                <p className="elev-legal">{AVISO_LEGAL}</p>

                <Sidebar
                    visible={painel}
                    position="right"
                    onHide={() => setPainel(false)}
                    className="elev-painel"
                    header={
                        <span className="elev-card-title">
                            <i className="pi pi-sparkles" aria-hidden="true" style={{ color: "var(--elev-gold)", marginRight: 8 }} />
                            Me explica minha carteira
                        </span>
                    }
                    pt={{ root: { role: "dialog", "aria-modal": true, "aria-label": "Me explica minha carteira" } as object }}
                >
                    <Assistente pergunta={pergunta} onPerguntaAtendida={() => setPergunta(null)} onAbrirFonte={abrirFonte} altura="100%" />
                </Sidebar>
            </main>
        </div>
    );
}

/** Rota inexistente, ou que o perfil não pode abrir (ex.: investidor em /equipe). */
const SemAcesso = ({ existe, inicio }: { existe: boolean; inicio: string }) => (
    <section className="elev-card elev-sem-acesso" aria-labelledby="sem-acesso-titulo">
        <i className={`pi ${existe ? "pi-lock" : "pi-compass"}`} aria-hidden="true" />
        <h1 id="sem-acesso-titulo">{existe ? "Acesso restrito" : "Página não encontrada"}</h1>
        <p className="elev-muted">{existe ? "Seu perfil não tem acesso a esta área." : "O endereço aberto não existe."}</p>
        <Button label="Ir para o início" icon="pi pi-home" className="elev-btn-light" onClick={() => navegar(inicio)} />
    </section>
);
