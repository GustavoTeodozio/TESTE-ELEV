import { type ReactNode, type RefObject, useRef } from "react";
import { InputNumber } from "primereact/inputnumber";
import type { Sonho } from "../api/tipos";

export const SONHOS: { id: Sonho; nome: string; icone: string; pergunta: string }[] = [
    { id: "carro", nome: "Um carro", icone: "pi pi-car", pergunta: "Quanto custa o carro?" },
    { id: "moto", nome: "Uma moto", icone: "pi pi-bolt", pergunta: "Quanto custa a moto?" },
    { id: "imovel", nome: "Um imóvel", icone: "pi pi-home", pergunta: "Quanto custa o imóvel?" },
    { id: "patrimonio", nome: "Aumentar o patrimônio", icone: "pi pi-chart-line", pergunta: "Quanto você quer juntar?" },
];

type Props = {
    sonho: Sonho | null;
    valor: number | null;
    onSonho: (s: Sonho | null) => void;
    onValor: (v: number | null) => void;
    erro?: string | null;
    /** pergunta opcional (cadastro): clicar de novo no sonho escolhido desmarca */
    opcional?: boolean;
    prefixo?: string;
    campoRef?: RefObject<HTMLInputElement | null>;
    /** botões ao lado do valor */
    children?: ReactNode;
};

/** "Qual é o seu sonho?" e quanto ele custa. Usado no cadastro (Convite) e na Visão geral (BarraSonho). */
export const CamposSonho = ({ sonho, valor, onSonho, onValor, erro, opcional, prefixo = "sonho", campoRef, children }: Props) => {
    const interno = useRef<HTMLInputElement>(null);
    const campo = campoRef ?? interno;
    const escolhido = SONHOS.find((s) => s.id === sonho);
    return (
        <>
            <div role="group" aria-labelledby={`${prefixo}-pergunta`}>
                <p className="elev-sonho-pergunta" id={`${prefixo}-pergunta`}>
                    Qual é o seu sonho?{opcional && " (opcional)"}
                </p>
                <div className="elev-sonho-opcoes">
                    {SONHOS.map((s) => (
                        <button
                            key={s.id}
                            type="button"
                            className="elev-sonho-opcao"
                            aria-pressed={sonho === s.id}
                            onClick={() => {
                                if (opcional && sonho === s.id) return onSonho(null);
                                onSonho(s.id);
                                setTimeout(() => campo.current?.focus(), 0);
                            }}
                        >
                            <i className={s.icone} aria-hidden="true" /> {s.nome}
                        </button>
                    ))}
                </div>
            </div>
            {escolhido && (
                <div className="elev-sonho-valor">
                    <label htmlFor={`${prefixo}-valor`}>{escolhido.pergunta}</label>
                    <div className="elev-sonho-valor-linha">
                        <InputNumber
                            inputRef={campo}
                            inputId={`${prefixo}-valor`}
                            value={valor}
                            onChange={(e) => onValor(e.value)}
                            mode="currency"
                            currency="BRL"
                            locale="pt-BR"
                            min={0}
                            placeholder="R$ 100.000,00"
                            invalid={!!erro}
                            pt={{ input: { root: erro ? { "aria-invalid": true, "aria-describedby": `${prefixo}-valor-erro` } : {} } } as object}
                        />
                        {children}
                    </div>
                    {erro && (
                        <small id={`${prefixo}-valor-erro`} className="elev-erro-campo" role="alert">
                            {erro}
                        </small>
                    )}
                </div>
            )}
        </>
    );
};
