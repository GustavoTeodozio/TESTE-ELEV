import type { ReactNode } from "react";
import { IconField } from "primereact/iconfield";
import { InputIcon } from "primereact/inputicon";
import { InputText } from "primereact/inputtext";
import { Sino } from "./Sino";

/**
 * Cabeçalho da página. Com `saudacao` (Visão geral), o nome da página vira a linha dourada de cima
 * e a saudação aparece grande, como no design; o título da página continua sendo o h1.
 * `progresso` (a barra do sonho) entra logo abaixo da saudação.
 */
export const PageHeader = ({ eyebrow, title, description, saudacao, progresso, acoes }: { eyebrow: string; title: string; description: string; saudacao?: string; progresso?: ReactNode; acoes?: ReactNode }) => (
    <header className="elev-header">
        {/* celular: barra de topo fixa, como em app nativo (logo à esquerda, notificações à direita) */}
        <div className="elev-appbar">
            <img className="elev-appbar-logo" src="/brand/elev-logo.png" alt="ELEV Invest" width={140} height={54} />
            <Sino className="elev-appbar-sino" />
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {saudacao ? (
                <>
                    <h1 className="elev-h1-eyebrow">{title}</h1>
                    <p className="elev-titulo elev-saudacao">{saudacao}</p>
                    {progresso}
                </>
            ) : (
                <>
                    <span className="elev-muted elev-header-eyebrow" style={{ fontSize: 14 }}>
                        {eyebrow}
                    </span>
                    <h1 className="elev-titulo" style={{ margin: 0, fontSize: 30, fontWeight: 600 }}>{title}</h1>
                </>
            )}
            <p className="elev-muted" style={{ margin: 0 }}>
                {description}
            </p>
        </div>
        {acoes ? (
            <div className="elev-header-actions elev-header-acoes-pagina">{acoes}</div>
        ) : (
        <div className="elev-header-actions">
            <IconField iconPosition="left" className="elev-search">
                <InputIcon className="pi pi-search" />
                <InputText placeholder="Buscar" aria-label="Buscar" />
            </IconField>
            <Sino className="elev-header-sino" />
        </div>
        )}
    </header>
);
