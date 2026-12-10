import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { type AporteBase, valorEm } from "../carteira";
import { alocacao, brl, NOME_CARTEIRA, PLANO } from "../data";
import { rolavel } from "./Tabelas";
import { Card } from "./ui";

type Linha = { lote: string; label: string; pct: number; color: string; capital: number; mensal: number; acumulado: number; vencimento: number };

/** Rentabilidade por lote: o capital aportado dividido pelos percentuais de `alocacao`, a 3% a.m. em juros simples. */
export const RentabilidadeLotes = ({ aportes, hoje = new Date() }: { aportes: AporteBase[]; hoje?: Date }) => {
    const capital = aportes.reduce((s, a) => s + a.principalCentavos, 0) / 100;
    const acumulado = valorEm(aportes, hoje) - capital;
    // no vencimento: principal + rendimento do prazo de cada aporte (aportes antigos podem ter outro prazo)
    const total = aportes.reduce((s, a) => s + a.principalCentavos * (1 + (a.taxaInvestidorMesBps / 10_000) * a.prazoMeses), 0) / 100;
    const linhas: Linha[] = alocacao.map((a) => {
        const f = a.pct / 100;
        return { ...a, capital: capital * f, mensal: capital * PLANO.remuneracaoInvestidorMes * f, acumulado: acumulado * f, vencimento: total * f };
    });

    return (
        <Card title="Rentabilidade por lote">
            <p className="elev-muted" style={{ marginTop: -6 }}>
                {NOME_CARTEIRA}. Cada lote rende 3% ao mês em juros simples sobre a parte do capital alocada nele.
            </p>
            <DataTable value={linhas} dataKey="lote" size="small" responsiveLayout="stack" breakpoint="760px" pt={rolavel("Rentabilidade por lote")} emptyMessage="Sem aportes.">
                <Column
                    header="Lote"
                    body={(l: Linha) => (
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                            <span style={{ width: 8, height: 8, borderRadius: 999, background: l.color }} aria-hidden="true" />
                            <strong>{l.lote}</strong>
                            <span className="elev-muted">{l.label}</span>
                        </span>
                    )}
                />
                <Column header="Alocação" align="right" body={(l: Linha) => `${l.pct}%`} />
                <Column header="Capital" align="right" body={(l: Linha) => brl(l.capital)} />
                <Column header="Rendimento mensal" align="right" body={(l: Linha) => brl(l.mensal)} />
                <Column header="Acumulado até hoje" align="right" body={(l: Linha) => <span className="elev-pos">{brl(l.acumulado)}</span>} />
                <Column header="No vencimento" align="right" body={(l: Linha) => brl(l.vencimento)} />
            </DataTable>
            <p className="elev-total-rede">
                Total: capital <strong>{brl(capital)}</strong> • rendimento mensal <strong>{brl(capital * PLANO.remuneracaoInvestidorMes)}</strong> • acumulado{" "}
                <strong>{brl(acumulado)}</strong> • no vencimento <strong>{brl(total)}</strong>
            </p>
        </Card>
    );
};
