import { useState } from "react";
import { Avatar } from "primereact/avatar";
import { Button } from "primereact/button";
import { Tag } from "primereact/tag";
import { rede } from "../data";
import { KpiCard } from "./KpiCard";
import { Card } from "./ui";

export const EquipeKpis = () => (
    <section aria-label="Indicadores da equipe" className="elev-row elev-kpis elev-kpis-curtos">
        <KpiCard label="Indicações diretas" value="3" icon="pi pi-user-plus" contexto="no nível 1" />
        <KpiCard label="Rede total" value="9" icon="pi pi-users" tone="green" contexto="parceiros na rede" />
        <KpiCard label="Níveis" value="2" icon="pi pi-sitemap" tone="blue" contexto="de profundidade" />
        <KpiCard label="Comissões" value="Desativadas" icon="pi pi-lock" contexto="aguardando validação jurídica" />
    </section>
);

export const RedeUnilevel = () => {
    const [abertos, setAbertos] = useState<Record<string, boolean>>({});

    return (
        <Card title="Rede de relacionamento Unilevel">
            <p className="elev-muted" style={{ marginTop: -6 }}>
                Clique em um parceiro para expandir a rede fictícia. Nenhuma remuneração por recrutamento ou aporte.
            </p>
            <div style={{ display: "flex", justifyContent: "center", margin: "12px 0 20px" }}>
                <div className="elev-card" style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 16px", borderColor: "var(--elev-gold-strong)" }}>
                    <Avatar label="UD" shape="circle" style={{ background: "var(--elev-gold-grad)", color: "var(--elev-on-gold)" }} />
                    <div>
                        <div style={{ fontWeight: 600 }}>Você</div>
                        <div className="elev-muted" style={{ fontSize: 13 }}>
                            Nível 0
                        </div>
                    </div>
                </div>
            </div>
            <div className="elev-row" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
                {rede.map((p) => {
                    const aberto = !!abertos[p.id];
                    return (
                        <div key={p.id} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                            <Button
                                outlined
                                className="elev-btn-ghost"
                                aria-expanded={aberto}
                                icon={aberto ? "pi pi-chevron-up" : "pi pi-chevron-down"}
                                iconPos="right"
                                label={p.nome}
                                onClick={() => setAbertos((s) => ({ ...s, [p.id]: !s[p.id] }))}
                            />
                            {aberto &&
                                p.indicados.map((n) => (
                                    <div key={n} className="elev-card" style={{ marginLeft: 16, padding: "10px 14px", display: "flex", alignItems: "center", fontSize: 14 }}>
                                        {n}
                                        <Tag value="Nível 2" severity="secondary" style={{ marginLeft: "auto" }} />
                                    </div>
                                ))}
                        </div>
                    );
                })}
            </div>
        </Card>
    );
};
