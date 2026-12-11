import { siglaDoLote } from "./LoteIcone";

/**
 * Faixa que passa sozinha com os últimos aportes feitos na ELEV (R$ 50 mil a R$ 100 mil).
 * Por enquanto os valores são de exemplo; quando houver um endpoint com os aportes reais, troque APORTES.
 */
const APORTES = [
    { valor: 75000, quem: "M. C.", lote: "LOTE AU 1226", quando: "há 2 min" },
    { valor: 52000, quem: "R. A.", lote: "LOTE AUTO 1226", quando: "há 6 min" },
    { valor: 100000, quem: "J. P.", lote: "LOTE IMB 1226", quando: "há 11 min" },
    { valor: 64300, quem: "C. N.", lote: "LOTE MOBI 1226", quando: "há 18 min" },
    { valor: 88500, quem: "F. L.", lote: "LOTE AU 1226", quando: "há 25 min" },
    { valor: 57800, quem: "A. R.", lote: "LOTE AUTO 1226", quando: "há 31 min" },
    { valor: 93000, quem: "B. S.", lote: "LOTE IMB 1226", quando: "há 40 min" },
    { valor: 70000, quem: "T. M.", lote: "LOTE MOBI 1226", quando: "há 52 min" },
];

const COR: Record<string, string> = { AU: "#FAD26A", AUTO: "#B9773E", MOBI: "#9DAA5C", IMB: "#EFE3C6" };
const reais = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

const Item = ({ a }: { a: (typeof APORTES)[number] }) => (
    <li className="elev-fita-item">
        <span className="elev-fita-cor" style={{ background: COR[siglaDoLote(a.lote)] }} aria-hidden="true" />
        <span className="elev-fita-texto">
            <strong>{reais(a.valor)}</strong>
            <span className="elev-muted">
                {a.quem} · {a.lote} · {a.quando}
            </span>
        </span>
    </li>
);

export const AportesRecentes = () => (
    <div className="elev-aportes-recentes" role="region" aria-labelledby="aportes-recentes-titulo">
        <div className="elev-aportes-recentes-topo">
            <span className="elev-pulso" aria-hidden="true" />
            <h3 id="aportes-recentes-titulo" className="elev-aportes-recentes-titulo">
                Últimos aportes na ELEV
            </h3>
            <span className="elev-muted" style={{ fontSize: 12 }}>
                valores de exemplo
            </span>
        </div>
        <div className="elev-fita">
            {/* a lista aparece duas vezes para a faixa dar a volta sem emenda; a cópia fica escondida do leitor de tela */}
            <div className="elev-fita-trilho">
                <ul aria-label="Aportes recentes">
                    {APORTES.map((a, i) => (
                        <Item key={i} a={a} />
                    ))}
                </ul>
                <ul aria-hidden="true">
                    {APORTES.map((a, i) => (
                        <Item key={i} a={a} />
                    ))}
                </ul>
            </div>
        </div>
    </div>
);
