import { useState } from "react";
import { Button } from "primereact/button";
import { Sidebar } from "primereact/sidebar";
import type { Fonte } from "./assistente";
import { AlocacaoCard } from "./components/AlocacaoCard";
import { AportesCard } from "./components/Aportes";
import { Assistente, type PerguntaExterna } from "./components/Assistente";
import { BottomNav } from "./components/BottomNav";
import { EquipeKpis, RedeUnilevel } from "./components/Equipe";
import { EstresseSimulador } from "./components/Estresse";
import { FechamentoMensal } from "./components/Fechamento";
import { IconRail, type PageId } from "./components/IconRail";
import { KpiRow } from "./components/KpiCard";
import { PageHeader } from "./components/PageHeader";
import { PatrimonioChart } from "./components/PatrimonioChart";
import { Simulador } from "./components/Simulador";
import { ExtratoTable, OperacoesTable } from "./components/Tabelas";
import { type Periodo, PeriodToolbar } from "./components/Toolbar";
import { Card } from "./components/ui";
import { AVISO_LEGAL } from "./data";
import { EXEMPLOS_ASSISTENTE } from "./assistente";
import { MESES_LONGOS, resultadoCarteira } from "./operacao";

const titulos: Record<PageId, { title: string; description: string }> = {
    overview: { title: "Visão geral", description: "Acompanhe patrimônio, alocação da carteira e movimentações recentes." },
    investimentos: { title: "Meus investimentos", description: "Seu aporte e as operações da carteira coletiva." },
    rentabilidade: { title: "Rentabilidade", description: "Como seu patrimônio evoluiu, o fechamento de cada mês e o que explica o resultado." },
    assistente: { title: "Assistente", description: "Pergunte sobre sua carteira e simule cenários de preço, manutenção e tempo parado." },
    equipe: { title: "Minha equipe", description: "Sua rede de relacionamento demonstrativa." },
    simulador: { title: "Simulador", description: "Projete seu aporte e teste a operação sob estresse." },
    extratos: { title: "Extratos", description: "Movimentações registradas na sua conta." },
};

export default function App() {
    const [page, setPage] = useState<PageId>("overview");
    const [periodo, setPeriodo] = useState<Periodo>(6);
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
    const perguntarMes = (mes: number) => {
        if (mes < 0) return;
        const nome = MESES_LONGOS[mes];
        setPergunta((p) => ({ texto: `Por que ${nome} ${resultadoCarteira(mes) < 0 ? "caiu" : "subiu"}?`, n: (p?.n ?? 0) + 1 }));
        setMesFechamento(mes);
        if (page === "overview") setPainel(true);
    };
    const abrirFonte = (f: Fonte) => {
        setPainel(false);
        setPage("rentabilidade");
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
            <IconRail page={page} onChange={trocarPagina} />
            <BottomNav page={page} onChange={trocarPagina} />
            <main className="elev-main">
                <PageHeader eyebrow="ELEV Invest" {...titulos[page]} />

                {(page === "overview" || page === "rentabilidade") && <PeriodToolbar periodo={periodo} onPeriodo={setPeriodo} onNovoAporte={novoAporte} />}

                {page === "overview" && (
                    <>
                        <KpiRow />
                        <div className="elev-row elev-split">
                            <PatrimonioChart periodo={periodo} onMes={perguntarMes} actions={botaoExplica} />
                            <AlocacaoCard onVerExtrato={() => trocarPagina("extratos")} />
                        </div>
                        <ExtratoTable rows={3} />
                    </>
                )}

                {page === "investimentos" && (
                    <>
                        <KpiRow />
                        <AportesCard pedidoAbrir={pedidoAporte} onPedidoAtendido={() => setPedidoAporte(false)} />
                        <OperacoesTable />
                        <Card title="Meu aporte">
                            <p style={{ margin: 0 }}>01/06/2026 • R$ 20.000,00 • Capital coletivo</p>
                            <p className="elev-muted" style={{ margin: "6px 0 0" }}>
                                Carência até 01/12/2026. Saída sujeita a contrato e liquidez.
                            </p>
                        </Card>
                    </>
                )}

                {page === "rentabilidade" && (
                    <>
                        <KpiRow />
                        <div className="elev-row elev-split elev-split-assistente">
                            <PatrimonioChart periodo={periodo} onMes={perguntarMes} />
                            <section className="elev-card elev-card-assistente" aria-labelledby="titulo-assistente">
                                <div className="elev-card-head">
                                    <h2 className="elev-card-title" id="titulo-assistente">
                                        <i className="pi pi-sparkles" aria-hidden="true" style={{ color: "var(--elev-gold)", marginRight: 8 }} />
                                        Me explica minha carteira
                                    </h2>
                                </div>
                                <Assistente pergunta={pergunta} onPerguntaAtendida={() => setPergunta(null)} onAbrirFonte={abrirFonte} altura={460} />
                            </section>
                        </div>
                        <FechamentoMensal
                            mes={mesFechamento}
                            onMes={(m) => {
                                setDestaque(null);
                                setMesFechamento(m);
                            }}
                            destaque={destaque}
                        />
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

                {page === "equipe" && (
                    <>
                        <EquipeKpis />
                        <RedeUnilevel />
                    </>
                )}

                {page === "simulador" && (
                    <>
                        <Simulador />
                        <EstresseSimulador />
                    </>
                )}

                {page === "extratos" && <ExtratoTable rows={10} title="Extrato demonstrativo" />}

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
