import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Tag } from "primereact/tag";
import { brl, extrato, meses, type Movimento, operacoes, resultados, type StatusOperacao } from "../data";
import { Card } from "./ui";

/** Deixa a área de rolagem lateral da tabela alcançável pelo teclado. */
export const rolavel = (nome: string) => ({ wrapper: { tabIndex: 0, role: "region", "aria-label": nome } as object });

const valorTag = (valor: number, neutro = false) => (
    <Tag value={`${!neutro && valor > 0 ? "+" : ""}${brl(valor)}`} severity={neutro || valor === 0 ? "secondary" : valor < 0 ? "danger" : "success"} />
);

export const ExtratoTable = ({ rows = 5, title = "Movimentações recentes" }: { rows?: number; title?: string }) => (
    <Card
        title={title}
        actions={
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Tag value={`${extrato.length} lançamentos`} severity="secondary" />
                <Button icon="pi pi-ellipsis-h" text rounded aria-label="Mais opções" />
            </div>
        }
    >
        <DataTable responsiveLayout="stack" breakpoint="760px" value={extrato} pt={rolavel("Movimentações")} paginator rows={rows} dataKey="id" size="small" paginatorTemplate="FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink">
            <Column field="id" header="Id" />
            <Column field="descricao" header="Descrição" body={(m: Movimento) => <span style={{ color: "var(--elev-text)", fontWeight: 500 }}>{m.descricao}</span>} />
            <Column field="tipo" header="Tipo" body={(m: Movimento) => <Tag value={m.tipo} severity={m.tipo === "Aporte" ? "info" : "success"} />} />
            <Column field="data" header="Data" />
            <Column field="valor" header="Valor" align="right" body={(m: Movimento) => valorTag(m.valor, m.tipo === "Aporte")} />
        </DataTable>
    </Card>
);

const statusSeverity: Record<StatusOperacao, "warning" | "info" | "success"> = {
    "Em regularização": "warning",
    "Em comercialização": "info",
    Vendido: "success",
};

export const OperacoesTable = () => (
    <Card title="Operações da carteira coletiva" actions={<Tag value="3 veículos" severity="secondary" />}>
        <DataTable responsiveLayout="stack" breakpoint="760px" value={operacoes} pt={rolavel("Operações")} dataKey="id" size="small">
            <Column field="id" header="Id" />
            <Column field="nome" header="Operação" body={(o: (typeof operacoes)[number]) => <span style={{ color: "var(--elev-text)", fontWeight: 500 }}>{o.nome}</span>} />
            <Column field="status" header="Status" body={(o: (typeof operacoes)[number]) => <Tag value={o.status} severity={statusSeverity[o.status]} />} />
            <Column field="custo" header="Custo coletivo" align="right" body={(o: (typeof operacoes)[number]) => brl(o.custo).replace(",00", "")} />
        </DataTable>
        <p className="elev-muted" style={{ fontSize: 13, margin: "12px 0 0" }}>
            Os valores são da carteira coletiva, não de uma participação individual por veículo.
        </p>
    </Card>
);

export const ResultadosTable = () => (
    <Card title="Resultados mensais">
        <DataTable responsiveLayout="stack" breakpoint="760px" pt={rolavel("Resultados mensais")} value={meses.map((m, i) => ({ mes: `${m}/2026`, valor: resultados[i] ?? 0 }))} dataKey="mes" size="small">
            <Column field="mes" header="Mês" />
            <Column field="valor" header="Resultado retido" align="right" body={(r: { valor: number }) => valorTag(r.valor)} />
        </DataTable>
    </Card>
);
