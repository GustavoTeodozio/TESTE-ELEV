import { useState } from "react";
import { Button } from "primereact/button";
import { Calendar } from "primereact/calendar";
import type { Nullable } from "primereact/ts-helpers";

export type Periodo = 3 | 6;

/** Barra de ações acima do gráfico. O período é fixo em 6 meses (o ciclo do contrato): sem seletor. */
export const PeriodToolbar = ({ onNovoAporte }: { onNovoAporte?: () => void }) => {
    const [datas, setDatas] = useState<Nullable<(Date | null)[]>>([new Date(2026, 5, 1), new Date(2026, 10, 30)]);

    return (
        <div
            style={{
                display: "flex",
                flexWrap: "wrap",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 12,
            }}
        >
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                {onNovoAporte && <Button label="Novo aporte" icon="pi pi-plus" className="elev-btn-light" size="small" onClick={onNovoAporte} />}
                <Button label="Exportar" icon="pi pi-download" iconPos="right" outlined className="elev-btn-ghost" size="small" />
                <label htmlFor="intervalo-datas" className="p-hidden-accessible">
                    Intervalo de datas
                </label>
                <Calendar
                    inputId="intervalo-datas"
                    value={datas}
                    onChange={(e) => setDatas(e.value)}
                    selectionMode="range"
                    readOnlyInput
                    dateFormat="dd/mm/yy"
                    aria-label="Intervalo de datas"
                    style={{ width: 230 }}
                />
            </div>
        </div>
    );
};
