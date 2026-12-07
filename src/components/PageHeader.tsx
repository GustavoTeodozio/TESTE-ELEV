import { Badge } from "primereact/badge";
import { Button } from "primereact/button";
import { IconField } from "primereact/iconfield";
import { InputIcon } from "primereact/inputicon";
import { InputText } from "primereact/inputtext";

const Sino = ({ className }: { className: string }) => (
    <Button text aria-label="Notificações, 1 nova" className={`p-overlay-badge elev-btn-ghost ${className}`} outlined icon="pi pi-bell">
        <Badge severity="danger" style={{ minWidth: 8, height: 8 }} />
    </Button>
);

export const PageHeader = ({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) => (
    <header className="elev-header">
        {/* celular: barra de topo fixa, como em app nativo (logo à esquerda, notificações à direita) */}
        <div className="elev-appbar">
            <img className="elev-appbar-logo" src="/brand/elev-logo.png" alt="ELEV Investing" width={140} height={52} />
            <Sino className="elev-appbar-sino" />
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span className="elev-muted elev-header-eyebrow" style={{ fontSize: 14 }}>
                {eyebrow}
            </span>
            <h1 style={{ margin: 0, fontSize: 26, fontWeight: 700 }}>{title}</h1>
            <p className="elev-muted" style={{ margin: 0 }}>
                {description}
            </p>
        </div>
        <div className="elev-header-actions">
            <IconField iconPosition="left" className="elev-search">
                <InputIcon className="pi pi-search" />
                <InputText placeholder="Buscar" aria-label="Buscar" />
            </IconField>
            <Sino className="elev-header-sino" />
        </div>
    </header>
);
