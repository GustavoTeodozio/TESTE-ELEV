import { useState } from "react";
import { Button } from "primereact/button";
import { Calendar } from "primereact/calendar";
import { SelectButton } from "primereact/selectbutton";
import type { Nullable } from "primereact/ts-helpers";

export type Periodo = 3 | 6;

export const PeriodToolbar = ({
    periodo,
    onPeriodo,
    onNovoAporte,
    mostrarPeriodo = true,
}: {
    periodo: Periodo;
    onPeriodo: (p: Periodo) => void;
    onNovoAporte?: () => void;
    /** Na visão geral o gráfico mostra sempre os 6 meses: sem seletor. */
    mostrarPeriodo?: boolean;
}) => {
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
            {mostrarPeriodo && (
                <SelectButton
                    value={periodo}
                    onChange={(e) => e.value && onPeriodo(e.value as Periodo)}
                    allowEmpty={false}
                    options={[
                        { label: "3 meses", value: 3 },
                        { label: "6 meses", value: 6 },
                    ]}
                    aria-label="Período"
                />
            )}
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <Button label="Novo aporte" icon="pi pi-plus" className="elev-btn-light" size="small" onClick={onNovoAporte} />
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
