import { type AporteBase, valorEm } from "../carteira";
import { brl, dataBR, PLANO } from "../data";

interface KpiCardProps {
    label: string;
    value: string;
    icon: string;
    tone?: "neutral" | "green" | "blue";
    /** Variação em destaque, colada ao valor (ex.: "7,50%"). */
    variacao?: string;
    /** Contexto da variação, na mesma linha (ex.: "desde o início"). */
    contexto?: string;
    /** Linha de apoio logo abaixo (ex.: "+ R$ 1.500,00 em rendimentos"). */
    nota?: string;
}

/** Card de indicador: rótulo e ícone no topo, valor e explicação agrupados logo abaixo (proximidade). */
export const KpiCard = ({ label, value, icon, tone = "neutral", variacao, contexto, nota }: KpiCardProps) => (
    <div className="elev-card elev-kpi">
        <div className="elev-kpi-head">
            <div className="elev-kpi-label">{label}</div>
            <div className={`elev-icon-tile ${tone === "neutral" ? "" : tone}`}>
                <i className={icon} aria-hidden="true" />
            </div>
        </div>
        <div className="elev-kpi-value">{value}</div>
        {(variacao || contexto) && (
            <div className="elev-kpi-delta">
                {variacao && (
                    <span className="elev-kpi-up">
                        <i className="pi pi-arrow-up-right" aria-hidden="true" /> {variacao}
                    </span>
                )}
                {contexto && <span>{contexto}</span>}
            </div>
        )}
        {nota && <div className="elev-kpi-note">{nota}</div>}
    </div>
);

const pctBR = (v: number) => `${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;

/** Indicadores do topo, calculados dos aportes (3% a.m. em juros simples, por mês completo). */
export const KpiRow = ({ aportes, hoje = new Date() }: { aportes: AporteBase[]; hoje?: Date }) => {
    const capital = aportes.reduce((s, a) => s + a.principalCentavos, 0) / 100;
    const atual = valorEm(aportes, hoje);
    const rendido = atual - capital;
    const mensal = aportes.reduce((s, a) => s + (a.principalCentavos * a.taxaInvestidorMesBps) / 10_000, 0) / 100;
    const primeiro = aportes.map((a) => a.dataAporte).sort()[0];
    return (
        <section aria-label="Indicadores" className="elev-row elev-kpis">
            <KpiCard label="Patrimônio total" value={brl(atual)} icon="pi pi-wallet" variacao={capital ? pctBR((rendido / capital) * 100) : undefined} contexto="desde o início" nota={`+ ${brl(rendido)} em rendimentos`} />
            <KpiCard
                label="Capital investido"
                value={brl(capital)}
                icon="pi pi-arrow-right-arrow-left"
                tone="green"
                contexto={aportes.length === 1 ? "1 aporte" : `${aportes.length} aportes`}
                nota={primeiro ? `desde ${dataBR(primeiro)}` : "nenhum aporte ainda"}
            />
            <KpiCard label="Rendimento mensal" value={brl(mensal)} icon="pi pi-bolt" tone="blue" contexto="3% ao mês" nota="juros simples sobre o principal" />
            <KpiCard label="Rendimento acumulado" value={brl(rendido)} icon="pi pi-shield" tone="green" contexto="meses completos" nota={`contrato de ${PLANO.prazoMeses} meses`} />
        </section>
    );
};
