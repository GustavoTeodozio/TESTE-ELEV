import { useState } from "react";
import { Button } from "primereact/button";
import { Calendar } from "primereact/calendar";
import { Dialog } from "primereact/dialog";

/** Primeiro dia do mês de uma data (o período do painel é sempre um mês inteiro). */
export const inicioDoMes = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);

/**
 * Barra de ações acima do gráfico: Invista aqui (investidor), Depósito, Saque agora e o mês exibido.
 * O período é sempre um mês: começa no mês do aporte mais recente e a pessoa pode trocar de mês.
 */
export const PeriodToolbar = ({ onNovoAporte, mes, onMes }: { onNovoAporte?: () => void; mes: Date; onMes: (mes: Date) => void }) => {
    const [aviso, setAviso] = useState<"saque" | "deposito" | null>(null);
    const fechar = () => setAviso(null);

    return (
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                {onNovoAporte && <Button label="Invista aqui" icon="pi pi-plus" className="elev-btn-light" size="small" onClick={onNovoAporte} />}
                <Button label="Depósito" icon="pi pi-download" outlined className="elev-btn-ghost" size="small" onClick={() => setAviso("deposito")} />
                <Button label="Saque agora" icon="pi pi-wallet" outlined className="elev-btn-ghost" size="small" onClick={() => setAviso("saque")} />
                <label htmlFor="mes-exibido" className="p-hidden-accessible">
                    Mês exibido
                </label>
                <Calendar
                    inputId="mes-exibido"
                    value={mes}
                    onChange={(e) => e.value && onMes(inicioDoMes(e.value as Date))}
                    view="month"
                    locale="pt-BR"
                    dateFormat="MM 'de' yy"
                    readOnlyInput
                    showIcon
                    style={{ width: 230 }}
                />
            </div>

            <Dialog
                header={aviso === "deposito" ? "Depósito" : "Saque em breve"}
                visible={aviso !== null}
                onHide={fechar}
                className="elev-dialog"
                style={{ width: "min(460px, 94vw)" }}
                footer={
                    <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                        {aviso === "deposito" && onNovoAporte && (
                            <Button
                                label="Registrar aporte"
                                icon="pi pi-plus"
                                outlined
                                className="elev-btn-ghost"
                                onClick={() => {
                                    fechar();
                                    onNovoAporte();
                                }}
                            />
                        )}
                        <Button label="Entendi" className="elev-btn-light" onClick={fechar} />
                    </div>
                }
            >
                {aviso === "deposito" ? (
                    <>
                        <p style={{ margin: 0 }}>Os dados para depósito (PIX e transferência) estarão disponíveis aqui em breve.</p>
                        <p className="elev-muted" style={{ margin: "8px 0 0" }}>
                            Depois de depositar, registre o valor em “Invista aqui” (mínimo de R$ 1.000,00). Enquanto isso, fale com seu consultor ou com a ELEV.
                        </p>
                    </>
                ) : (
                    <>
                        <p style={{ margin: 0 }}>A solicitação de saque pelo painel estará disponível em breve.</p>
                        <p className="elev-muted" style={{ margin: "8px 0 0" }}>
                            Enquanto isso, fale com seu consultor ou com a ELEV. O principal é restituído no vencimento do contrato.
                        </p>
                    </>
                )}
            </Dialog>
        </div>
    );
};
