import { Badge } from "primereact/badge";
import { Button } from "primereact/button";
import { IconField } from "primereact/iconfield";
import { InputIcon } from "primereact/inputicon";
import { InputText } from "primereact/inputtext";
import { Tag } from "primereact/tag";

export const PageHeader = ({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) => (
    <header className="elev-header">
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span className="elev-muted" style={{ fontSize: 14 }}>
                    {eyebrow}
                </span>
                <Tag severity="success" value="Demonstração" icon="pi pi-circle-fill" style={{ fontSize: 11 }} />
            </div>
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
            <Button text aria-label="Notificações, 1 nova" className="p-overlay-badge elev-btn-ghost" outlined icon="pi pi-bell">
                <Badge severity="danger" style={{ minWidth: 8, height: 8 }} />
            </Button>
        </div>
    </header>
);
