import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { InputNumber } from "primereact/inputnumber";
import { Message } from "primereact/message";
import { api, baixarDaApi, dataBr, ErroApi, reais } from "../api/cliente";
import type { Aporte } from "../api/tipos";
import { brl, calcularAporte, dataBR, PLANO } from "../data";
import { KpiCard } from "./KpiCard";
import { rolavel } from "./Tabelas";

const hojeISO = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const deISO = (iso: string) => {
    const [a, m, d] = iso.split("-").map(Number) as [number, number, number];
    return new Date(a, m - 1, d);
};
/** Soma meses sem "transbordar": 31/01 + 1 mês = 28/02 (ou 29/02), não 03/03. */
const somaMeses = (d: Date, m: number) => {
    const ultimo = new Date(d.getFullYear(), d.getMonth() + m + 1, 0).getDate();
    return new Date(d.getFullYear(), d.getMonth() + m, Math.min(d.getDate(), ultimo));
};
/** Meses de rendimento já creditados num aporte (meses completos desde o aporte, até o prazo). */
export const mesesCreditados = (a: Pick<Aporte, "dataAporte" | "prazoMeses">, hoje = new Date()) => {
    const ini = deISO(a.dataAporte);
    let m = (hoje.getFullYear() - ini.getFullYear()) * 12 + (hoje.getMonth() - ini.getMonth());
    if (hoje.getDate() < ini.getDate()) m -= 1;
    return Math.max(0, Math.min(m, a.prazoMeses));
};
const encerrado = (a: Aporte, hoje = new Date()) => deISO(a.vencimento) <= hoje;

/** Abre o checkout da empresa de pagamento (o servidor cria o link ou reaproveita o que ainda vale). */
export const irParaPagamento = async (aporteId: string) => {
    const r = await api<{ url: string }>("POST", `/aportes/${aporteId}/pagamento`);
    window.location.assign(r.url);
};

/** Indicadores de Meus investimentos, calculados dos contratos (aportes) da conta. */
export const KpisInvestimentos = ({ aportes, hoje = new Date() }: { aportes: Aporte[]; hoje?: Date }) => {
    const ativos = aportes.filter((a) => !encerrado(a, hoje));
    const capital = ativos.reduce((s, a) => s + a.principalCentavos, 0);
    // acumulado dos contratos em curso (o que os encerrados renderam aparece na tabela)
    const creditado = ativos.reduce((s, a) => s + mesesCreditados(a, hoje) * a.rendimentoMensalCentavos, 0);
    const meses = ativos.reduce((s, a) => s + mesesCreditados(a, hoje), 0);
    // próximo crédito: o aniversário mensal mais próximo entre os contratos ativos
    const proximos = ativos.map((a) => ({ data: somaMeses(deISO(a.dataAporte), mesesCreditados(a, hoje) + 1), valor: a.rendimentoMensalCentavos }));
    const dataProx = proximos.length ? new Date(Math.min(...proximos.map((p) => +p.data))) : null;
    const valorProx = dataProx ? proximos.filter((p) => +p.data === +dataProx).reduce((s, p) => s + p.valor, 0) : 0;
    const noVencimento = ativos.reduce((s, a) => s + a.totalNoVencimentoCentavos, 0);
    const n = ativos.length;
    return (
        <section aria-label="Indicadores" className="elev-row elev-kpis elev-kpis-visao elev-kpis-tons">
            <KpiCard label="Capital investido" value={reais(capital)} icon="pi pi-wallet" contexto={n === 1 ? "1 contrato ativo" : `${n} contratos ativos`} />
            <KpiCard label="Rendimento acumulado" value={reais(creditado)} icon="pi pi-chart-line" tone="green" contexto={meses === 1 ? "1 mês creditado" : `${meses} meses creditados`} />
            <KpiCard label="Próximo crédito" value={reais(valorProx)} icon="pi pi-calendar" tone="blue" contexto={dataProx ? `em ${dataBR(hojeISO(dataProx))}` : "sem contrato ativo"} />
            <KpiCard label="Total no vencimento" value={reais(noVencimento)} icon="pi pi-flag" contexto={`contrato de ${PLANO.prazoMeses} meses`} />
        </section>
    );
};

/** Tabela "Meus contratos": cada aporte gera um contrato de 12 meses. */
/** Botões do contrato de um aporte: o PDF gerado pelo sistema e, quando anexado, o assinado. */
export const BotoesContrato = ({ a }: { a: Aporte }) => {
    const [erro, setErro] = useState<string | null>(null);
    const baixar = (caminho: string, nome: string) => {
        setErro(null);
        baixarDaApi(caminho, nome).catch((e: unknown) => setErro(e instanceof ErroApi ? e.message : "Não foi possível baixar."));
    };
    const quando = dataBr(a.dataAporte);
    return (
        <span className="elev-contrato-botoes">
            <Button label="Contrato" icon="pi pi-file-pdf" text size="small" aria-label={`Baixar contrato do aporte de ${quando}, ${reais(a.principalCentavos)}`} onClick={() => baixar(`/aportes/${a.id}/contrato`, "contrato-elev.pdf")} />
            {a.contratoAssinadoEm && (
                <Button
                    label="Assinado"
                    icon="pi pi-verified"
                    text
                    size="small"
                    aria-label={`Baixar contrato assinado do aporte de ${quando}, ${reais(a.principalCentavos)}`}
                    onClick={() => baixar(`/aportes/${a.id}/contrato-assinado`, "contrato-elev-assinado.pdf")}
                />
            )}
            {a.pagamento?.comprovanteUrl && (
                <a
                    className="p-button p-component p-button-text p-button-sm"
                    href={a.pagamento.comprovanteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Ver comprovante do pagamento do aporte de ${quando}, ${reais(a.principalCentavos)} (abre em nova aba)`}
                >
                    <span className="p-button-icon p-button-icon-left pi pi-receipt" aria-hidden="true" />
                    <span className="p-button-label">Comprovante</span>
                </a>
            )}
            {erro && (
                <small className="elev-erro-campo" role="alert">
                    {erro}
                </small>
            )}
        </span>
    );
};

/** "Pagar": abre o checkout de pagamento para o aporte que ainda aguarda pagamento. */
const BotaoPagar = ({ a }: { a: Aporte }) => {
    const [abrindo, setAbrindo] = useState(false);
    const [erro, setErro] = useState<string | null>(null);
    const pagar = async () => {
        setAbrindo(true);
        setErro(null);
        try {
            await irParaPagamento(a.id);
        } catch (e) {
            setErro(e instanceof ErroApi ? e.message : "Não foi possível abrir o pagamento.");
            setAbrindo(false);
        }
    };
    return (
        <>
            <Button
                label="Pagar"
                icon="pi pi-credit-card"
                size="small"
                className="elev-btn-neon"
                loading={abrindo}
                aria-label={`Pagar com Pix ou cartão o aporte de ${dataBr(a.dataAporte)}, ${reais(a.principalCentavos)}`}
                onClick={() => void pagar()}
            />
            {erro && (
                <small className="elev-erro-campo" role="alert">
                    {erro}
                </small>
            )}
        </>
    );
};

/**
 * Volta do checkout: a empresa de pagamento manda a pessoa para /investimentos?pagamento=<aporte>&...
 * A tela repassa os outros parâmetros como vieram (quem sabe lê-los é o servidor) e o servidor confere na hora;
 * depois o endereço fica limpo.
 */
export const RetornoPagamento = ({ onConferido }: { onConferido: () => void }) => {
    const [aviso, setAviso] = useState<{ tipo: "success" | "info"; texto: string } | null>(null);
    const feito = useRef(false);
    useEffect(() => {
        const busca = new URLSearchParams(location.search);
        const aporteId = busca.get("pagamento");
        if (!aporteId || feito.current) return;
        feito.current = true;
        history.replaceState(null, "", location.pathname);
        busca.delete("pagamento");
        setAviso({ tipo: "info", texto: "Conferindo seu pagamento…" });
        api<{ situacao: string }>("POST", `/aportes/${aporteId}/pagamento/conferir`, Object.fromEntries(busca))
            .then((r) =>
                setAviso(
                    r.situacao === "confirmado" || r.situacao === "ja_confirmado"
                        ? { tipo: "success", texto: "Pagamento confirmado. Seu aporte está ativo e já começa a render." }
                        : r.situacao === "sem_dados"
                          ? { tipo: "info", texto: "Quando o pagamento for aprovado, o aporte aparece como Ativo em Meus contratos." }
                          : { tipo: "info", texto: "Recebemos seu pagamento e estamos confirmando. Avisamos no sino assim que estiver ativo." },
                ),
            )
            .catch(() => setAviso({ tipo: "info", texto: "Recebemos seu pagamento e estamos confirmando. Avisamos no sino assim que estiver ativo." }))
            .finally(onConferido);
    }, [onConferido]);
    if (!aviso) return null;
    return <Message severity={aviso.tipo} text={aviso.texto} className="elev-msg-bloco" role="status" />;
};

const aguardando = (a: Aporte) => a.status === "aguardando_pagamento";

export const ContratosCard = ({
    aportes,
    carregando,
    erro,
    pagamentoOnline = false,
}: {
    aportes: Aporte[];
    carregando: boolean;
    erro: string | null;
    pagamentoOnline?: boolean;
}) => {
    const hoje = new Date();
    return (
        <section className="elev-card elev-contratos" aria-labelledby="titulo-contratos">
            <div className="elev-card-head">
                <h2 className="elev-card-title" id="titulo-contratos">
                    Meus contratos
                </h2>
                <span className="elev-muted elev-card-sub">Cada aporte gera um contrato de {PLANO.prazoMeses} meses</span>
            </div>
            {erro && <Message severity="error" text={erro} style={{ marginBottom: 12 }} />}
            <DataTable
                responsiveLayout="stack"
                breakpoint="760px"
                value={aportes}
                loading={carregando}
                pt={rolavel("Tabela de contratos")}
                dataKey="id"
                size="small"
                emptyMessage="Nenhum contrato ainda. Faça o primeiro aporte em “Novo aporte”."
            >
                <Column header="Aporte" body={(a: Aporte) => <strong className="elev-forte">{dataBr(a.dataAporte)}</strong>} />
                <Column header="Valor" body={(a: Aporte) => reais(a.principalCentavos)} />
                <Column header="Taxa" body={(a: Aporte) => `${(a.taxaInvestidorMesBps / 100).toLocaleString("pt-BR")}% a.m.`} />
                <Column header="Vencimento" body={(a: Aporte) => dataBr(a.vencimento)} />
                <Column header="Rendido" body={(a: Aporte) => (aguardando(a) ? <span className="elev-muted">—</span> : <span className="elev-valor-ganho">{reais(mesesCreditados(a, hoje) * a.rendimentoMensalCentavos)}</span>)} />
                <Column
                    header="Status"
                    body={(a: Aporte) =>
                        aguardando(a) ? (
                            <span className="elev-contrato-botoes">
                                <span className="elev-pilula is-ouro">Aguardando pagamento</span>
                                {pagamentoOnline && <BotaoPagar a={a} />}
                            </span>
                        ) : encerrado(a, hoje) ? (
                            <span className="elev-pilula">Encerrado</span>
                        ) : (
                            <span className="elev-pilula is-ativo">Ativo</span>
                        )
                    }
                />
                <Column header="Contrato" body={(a: Aporte) => <BotoesContrato a={a} />} />
            </DataTable>
        </section>
    );
};

export type NovoAporteRef = { focar: (valor?: number) => void };
const SUGESTOES = [1_000, 5_000, 10_000, 50_000];

/** Cartão "Novo aporte" ao lado dos contratos: valor, atalhos, prévia do contrato e confirmação. */
/** `paraMim`: o admin investindo com a própria conta (sem ele, a API entenderia um lançamento para outro investidor). */
export const NovoAporteCard = forwardRef<NovoAporteRef, { consultor: string | null; onSalvo: () => void; paraMim?: boolean; pagamentoOnline?: boolean }>(({ consultor, onSalvo, paraMim = false, pagamentoOnline = false }, ref) => {
    const [valor, setValor] = useState<number | null>(null);
    const [tentou, setTentou] = useState(false);
    const [enviando, setEnviando] = useState(false);
    const [erroServidor, setErroServidor] = useState<string | null>(null);
    const [feito, setFeito] = useState<string | null>(null);
    const secao = useRef<HTMLElement>(null);
    const campo = useRef<HTMLInputElement>(null);
    useImperativeHandle(ref, () => ({
        focar: (v?: number) => {
            if (v) setValor(v);
            secao.current?.scrollIntoView({ behavior: "smooth", block: "center" });
            campo.current?.focus({ preventScroll: true });
        },
    }));

    const calc = useMemo(() => calcularAporte(valor ?? 0, null), [valor]);
    // o admin, com a própria conta, pode testar o pagamento a partir de R$ 1,00
    const minimo = paraMim ? PLANO.aporteMinimoAdmin : PLANO.aporteMinimo;
    const erro = !valor || valor <= 0 ? "Informe o valor do aporte." : valor < minimo ? `O aporte mínimo é de ${brl(minimo)}.` : "";
    const mostrarErro = tentou && !!erro;

    const confirmar = async () => {
        setTentou(true);
        setFeito(null);
        if (erro || !valor) return campo.current?.focus();
        setEnviando(true);
        setErroServidor(null);
        try {
            const novo = await api<Aporte>("POST", "/aportes", { valorCentavos: Math.round(valor * 100), dataAporte: hojeISO(), ...(paraMim ? { paraMim: true } : {}) });
            setValor(null);
            setTentou(false);
            onSalvo();
            if (pagamentoOnline) {
                setFeito(`Aporte de ${brl(valor)} registrado. Abrindo o pagamento…`);
                try {
                    await irParaPagamento(novo.id);
                    return; // a página vai para o checkout
                } catch {
                    setFeito(null);
                    setErroServidor(`Aporte de ${brl(valor)} registrado, mas não conseguimos abrir o pagamento agora. Use “Pagar” em Meus contratos.`);
                    return;
                }
            }
            setFeito(`Aporte de ${brl(valor)} registrado. Ele começa a render quando a ELEV confirmar o pagamento; o contrato já está em Meus contratos.`);
        } catch (e) {
            setErroServidor(e instanceof ErroApi ? (Object.values(e.campos)[0] ?? e.message) : "Não foi possível registrar o aporte.");
        } finally {
            setEnviando(false);
        }
    };

    return (
        <section ref={secao} className="elev-card elev-novo-aporte" aria-labelledby="titulo-novo-aporte">
            <p className="elev-novo-aporte-eyebrow">Invista aqui</p>
            <h2 className="elev-card-title" id="titulo-novo-aporte">
                Novo aporte
            </h2>
            <div className="elev-field">
                <label htmlFor="ap-valor">Valor do aporte</label>
                <InputNumber
                    inputRef={campo}
                    inputId="ap-valor"
                    value={valor}
                    onValueChange={(e) => setValor(e.value ?? null)}
                    mode="currency"
                    currency="BRL"
                    locale="pt-BR"
                    min={0}
                    placeholder="R$ 0,00"
                    invalid={mostrarErro}
                    className="elev-valor-grande"
                    pt={{ input: { root: { "aria-describedby": ["ap-valor-ajuda", mostrarErro && "ap-valor-erro"].filter(Boolean).join(" "), ...(mostrarErro ? { "aria-invalid": true } : {}) } } } as object}
                />
                <small id="ap-valor-ajuda" className="elev-muted">
                    Mínimo de {brl(minimo)}
                </small>
                {mostrarErro && (
                    <small id="ap-valor-erro" role="alert" className="elev-erro-campo">
                        {erro}
                    </small>
                )}
            </div>
            <div className="elev-sugestoes" role="group" aria-label="Valores sugeridos">
                {SUGESTOES.map((v) => (
                    <button key={v} type="button" className={`elev-sugestao${valor === v ? " is-ativa" : ""}`} aria-pressed={valor === v} onClick={() => setValor(v)}>
                        {brl(v).replace(",00", "")}
                    </button>
                ))}
            </div>
            <div className="elev-previa">
                <p className="elev-previa-titulo" id="titulo-previa">Prévia do contrato</p>
                <dl aria-labelledby="titulo-previa">
                <div>
                    <dt>Prazo</dt>
                    <dd>{PLANO.prazoMeses} meses</dd>
                </div>
                <div>
                    <dt>Rendimento</dt>
                    <dd>{PLANO.remuneracaoInvestidorMes * 100}% ao mês</dd>
                </div>
                <div>
                    <dt>Crédito mensal</dt>
                    <dd className="elev-valor-ganho">{brl(calc.remuneracaoMensal)}</dd>
                </div>
                <div>
                    <dt>Total no vencimento</dt>
                    <dd className="elev-valor-ouro">{brl((valor ?? 0) + calc.remuneracaoTotal)}</dd>
                </div>
                <div>
                    <dt>Indicado por</dt>
                    <dd>{consultor ?? "ELEV (aporte direto)"}</dd>
                </div>
                </dl>
            </div>
            {valor !== null && valor >= PLANO.limiteCompliance && (
                <Message
                    severity="warn"
                    role="note"
                    className="elev-msg-bloco"
                    text={`Aportes a partir de ${brl(PLANO.limiteCompliance)} passam pela análise de compliance da ELEV.`}
                />
            )}
            {erroServidor && <Message severity="error" text={erroServidor} className="elev-msg-bloco" />}
            {feito && (
                <p role="status" className="elev-aporte-feito">
                    <i className="pi pi-check-circle" aria-hidden="true" /> {feito}
                </p>
            )}
            <Button label={pagamentoOnline ? "Confirmar e pagar" : "Confirmar aporte"} loading={enviando} className="elev-btn-light elev-btn-largo" onClick={confirmar} />
            <p className="elev-muted elev-letra-miuda">
                {pagamentoOnline
                    ? "O contrato é gerado ao confirmar e fica em Meus contratos. Você paga por Pix ou cartão no checkout de pagamento; o aporte começa a render quando o pagamento é confirmado. No cartão parcelado, os juros ficam por sua conta."
                    : "O contrato é gerado ao confirmar e fica disponível em Meus contratos. O aporte começa a render quando a ELEV confirma o pagamento."}
            </p>
        </section>
    );
});
NovoAporteCard.displayName = "NovoAporteCard";
