import { useState } from "react";
import { AlocacaoCard } from "./components/AlocacaoCard";
import { AportesCard } from "./components/Aportes";
import { BottomNav } from "./components/BottomNav";
import { EquipeKpis, RedeUnilevel } from "./components/Equipe";
import { IconRail, type PageId } from "./components/IconRail";
import { KpiRow } from "./components/KpiCard";
import { PageHeader } from "./components/PageHeader";
import { PatrimonioChart } from "./components/PatrimonioChart";
import { Simulador } from "./components/Simulador";
import { ExtratoTable, OperacoesTable, ResultadosTable } from "./components/Tabelas";
import { type Periodo, PeriodToolbar } from "./components/Toolbar";
import { Card } from "./components/ui";
import { AVISO_LEGAL } from "./data";

const titulos: Record<PageId, { title: string; description: string }> = {
    overview: { title: "Visão geral", description: "Acompanhe patrimônio, alocação da carteira e movimentações recentes." },
    investimentos: { title: "Meus investimentos", description: "Seu aporte e as operações da carteira coletiva." },
    rentabilidade: { title: "Rentabilidade", description: "Como seu patrimônio evoluiu mês a mês." },
    equipe: { title: "Minha equipe", description: "Sua rede de relacionamento demonstrativa." },
    simulador: { title: "Simulador", description: "Projete cenários hipotéticos de aporte." },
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

    return (
        <div className="elev-shell">
            <IconRail page={page} onChange={setPage} />
            <BottomNav page={page} onChange={setPage} />
            <main className="elev-main">
                <PageHeader eyebrow="ELEV Invest" {...titulos[page]} />

                {(page === "overview" || page === "rentabilidade") && <PeriodToolbar periodo={periodo} onPeriodo={setPeriodo} onNovoAporte={novoAporte} />}

                {page === "overview" && (
                    <>
                        <KpiRow />
                        <div className="elev-row elev-split">
                            <PatrimonioChart periodo={periodo} />
                            <AlocacaoCard onVerExtrato={() => setPage("extratos")} />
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
                        <PatrimonioChart periodo={periodo} />
                        <ResultadosTable />
                    </>
                )}

                {page === "equipe" && (
                    <>
                        <EquipeKpis />
                        <RedeUnilevel />
                    </>
                )}

                {page === "simulador" && <Simulador />}

                {page === "extratos" && <ExtratoTable rows={10} title="Extrato demonstrativo" />}

                <p className="elev-legal">{AVISO_LEGAL}</p>
            </main>
        </div>
    );
}
