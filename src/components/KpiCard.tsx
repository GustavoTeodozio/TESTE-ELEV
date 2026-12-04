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

export const KpiRow = () => (
    <section aria-label="Indicadores" className="elev-row elev-kpis">
        <KpiCard label="Patrimônio total" value="R$ 21.500,00" icon="pi pi-wallet" variacao="7,50%" contexto="desde o início" nota="+ R$ 1.500,00 em rendimentos" />
        <KpiCard label="Capital investido" value="R$ 20.000,00" icon="pi pi-arrow-right-arrow-left" tone="green" contexto="Aporte inicial" nota="em 01/06/2026" />
        <KpiCard label="Resultado do último mês" value="+2,38%" icon="pi pi-bolt" tone="blue" contexto="Novembro" nota="+ R$ 500,00 no mês" />
        <KpiCard label="Resultado acumulado" value="+7,50%" icon="pi pi-shield" tone="green" contexto="Jun a Nov" nota="+ R$ 1.500,00 no período" />
    </section>
);
