import { Button } from "primereact/button";

/** Ações da Visão geral: Invista aqui e Saque agora. */
export const PeriodToolbar = ({ onNovoAporte, onSaque }: { onNovoAporte: () => void; onSaque: () => void }) => (
    <div className="elev-barra-acoes" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
        <Button label="Invista aqui" icon="pi pi-plus" className="elev-btn-light elev-btn-invista" onClick={onNovoAporte} />
        <Button label="Saque agora" icon="pi pi-arrow-down" outlined className="elev-btn-ghost elev-btn-acao" onClick={onSaque} />
    </div>
);
