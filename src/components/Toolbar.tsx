import { useState } from "react";
import { Button } from "primereact/button";
import { Dialog } from "primereact/dialog";

/** Ações da Visão geral: Invista aqui (investidor) e Saque agora. */
export const PeriodToolbar = ({ onNovoAporte }: { onNovoAporte?: () => void }) => {
    const [saque, setSaque] = useState(false);
    return (
        <div className="elev-barra-acoes" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
            {onNovoAporte && <Button label="Invista aqui" icon="pi pi-plus" className="elev-btn-light elev-btn-invista" onClick={onNovoAporte} />}
            <Button label="Saque agora" icon="pi pi-arrow-down" outlined className="elev-btn-ghost elev-btn-acao" onClick={() => setSaque(true)} />
            <SaqueEmBreve visivel={saque} onFechar={() => setSaque(false)} />
        </div>
    );
};

/** Aviso do "Saque agora" enquanto a solicitação de saque pelo painel não existe. */
export const SaqueEmBreve = ({ visivel, onFechar }: { visivel: boolean; onFechar: () => void }) => (
    <Dialog
        header="Saque em breve"
        visible={visivel}
        onHide={onFechar}
        className="elev-dialog"
        style={{ width: "min(460px, 94vw)" }}
        footer={
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <Button label="Entendi" className="elev-btn-light" onClick={onFechar} />
            </div>
        }
    >
        <p style={{ margin: 0 }}>A solicitação de saque pelo painel estará disponível em breve.</p>
        <p className="elev-muted" style={{ margin: "8px 0 0" }}>
            Enquanto isso, fale com seu consultor ou com a ELEV. O principal é restituído no vencimento do contrato.
        </p>
    </Dialog>
);
