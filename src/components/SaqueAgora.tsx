import { useState } from "react";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { InputNumber } from "primereact/inputnumber";
import { Message } from "primereact/message";
import { Skeleton } from "primereact/skeleton";
import { api, dataBr, ErroApi, reais } from "../api/cliente";
import { CLASSE_STATUS_SAQUE, destinoPix, type MeuSaque, NOME_STATUS_SAQUE, type PedidoSaque } from "../api/tipos";
import { useApi } from "../api/useApi";
import { rolavel } from "./Tabelas";

/** O que admin e consultor veem: a mesma tela, com números de exemplo e sem registrar nada. */
const EXEMPLO: MeuSaque = {
    rendimentosCentavos: 1_800_00,
    capitalLiberadoCentavos: 0,
    sacadoCentavos: 0,
    disponivelCentavos: 1_800_00,
    prazoDiasUteis: 2,
    taxaCentavos: 0,
    chaves: [
        { tipo: "cpf", mascara: "***.482.117-**" },
        { tipo: "email", mascara: "in***@email.com" },
    ],
    pedidos: [
        { id: "ex-1", tipo: "rendimento", valorCentavos: 600_00, chavePixTipo: "cpf", chavePix: "***.482.117-**", status: "pendente", motivoRecusa: null, criadoEm: "2026-12-01T12:00:00Z", pagoEm: null },
        { id: "ex-2", tipo: "vencimento", valorCentavos: 13_600_00, chavePixTipo: "cpf", chavePix: "***.482.117-**", status: "pago", motivoRecusa: null, criadoEm: "2026-03-01T12:00:00Z", pagoEm: "2026-03-02T12:00:00Z" },
    ],
};

const PASSOS = [
    { titulo: "Você pede o saque", texto: "O valor sai do disponível na hora." },
    { titulo: "O financeiro confere", texto: "O operador financeiro aprova o pagamento." },
    { titulo: "O dinheiro cai na sua conta", texto: "Você recebe o comprovante no extrato." },
];

/**
 * Tela "Saque agora": o investidor pede o saque dos rendimentos creditados (e do capital dos contratos vencidos);
 * o consultor, das comissões já creditadas. `previa` (admin): dados de exemplo, sem registrar.
 */
export const SaqueAgora = ({ previa }: { previa: boolean }) => {
    const real = useApi(() => (previa ? Promise.resolve(EXEMPLO) : api<MeuSaque>("GET", "/saques")), [previa]);
    const dados = real.dados;
    const [valor, setValor] = useState<number | null>(null);
    const [chave, setChave] = useState(0);
    const [tentou, setTentou] = useState(false);
    const [enviando, setEnviando] = useState(false);
    const [erroServidor, setErroServidor] = useState<string | null>(null);
    const [feito, setFeito] = useState<string | null>(null);

    if (real.erro) return <Message severity="error" text={real.erro} />;
    if (!dados) return <Skeleton height="420px" />;

    const disponivel = dados.disponivelCentavos / 100;
    const escolhida = dados.chaves[chave % dados.chaves.length]!;
    const erro = !valor || valor <= 0 ? "Informe o valor do saque." : valor > disponivel ? "O valor passa do disponível para saque." : "";
    const mostrarErro = tentou && !!erro;
    const recebe = Math.max(0, (valor ?? 0) * 100 - dados.taxaCentavos);

    const pedir = async () => {
        setTentou(true);
        setFeito(null);
        setErroServidor(null);
        if (erro || !valor) return document.getElementById("saque-valor")?.focus();
        if (previa) {
            setFeito(`Prévia: um saque de ${reais(Math.round(valor * 100))} entraria na fila do financeiro. Só investidores e consultores pedem saque.`);
            return;
        }
        setEnviando(true);
        try {
            await api("POST", "/saques", { valorCentavos: Math.round(valor * 100), chavePix: escolhida.tipo });
            setFeito(`Pedido de saque de ${reais(Math.round(valor * 100))} enviado. Acompanhe em Meus pedidos.`);
            setValor(null);
            setTentou(false);
            await real.recarregar();
        } catch (e) {
            setErroServidor(e instanceof ErroApi ? (Object.values(e.campos)[0] ?? e.message) : "Não foi possível pedir o saque.");
        } finally {
            setEnviando(false);
        }
    };

    return (
        <div className="elev-row elev-saque-linha">
            <section className="elev-card elev-saque" aria-labelledby="titulo-saque">
                <p className="elev-saque-eyebrow">Saque agora</p>
                <h2 className="elev-card-title" id="titulo-saque">
                    Quanto você quer sacar?
                </h2>
                <div className="elev-saque-disponivel">
                    <span>Disponível para saque</span>
                    <strong>{reais(dados.disponivelCentavos)}</strong>
                </div>
                <div className="elev-field">
                    <label htmlFor="saque-valor">Valor do saque</label>
                    <InputNumber
                        inputId="saque-valor"
                        value={valor}
                        onValueChange={(e) => setValor(e.value ?? null)}
                        mode="currency"
                        currency="BRL"
                        locale="pt-BR"
                        min={0}
                        placeholder="R$ 0,00"
                        invalid={mostrarErro}
                        className="elev-valor-grande"
                        pt={{ input: { root: mostrarErro ? { "aria-invalid": true, "aria-describedby": "saque-valor-erro" } : {} } } as object}
                    />
                    {mostrarErro && (
                        <small id="saque-valor-erro" role="alert" className="elev-erro-campo">
                            {erro}
                        </small>
                    )}
                    <button type="button" className="elev-link-acao-neon" disabled={!dados.disponivelCentavos} onClick={() => setValor(disponivel)}>
                        Sacar tudo
                    </button>
                </div>
                <div className="elev-field">
                    <span className="elev-rotulo" id="saque-destino-rotulo">
                        Receber em
                    </span>
                    <div className="elev-saque-destino" aria-labelledby="saque-destino-rotulo" role="group">
                        <div>
                            <strong>Pix — chave {escolhida.tipo === "cpf" ? "CPF" : "e-mail"}</strong>
                            <span className="elev-muted">{escolhida.mascara} · em seu nome</span>
                        </div>
                        {dados.chaves.length > 1 && (
                            <button
                                type="button"
                                className="elev-link-acao-ouro"
                                aria-label={`Trocar chave Pix (agora: ${escolhida.tipo === "cpf" ? "CPF" : "e-mail"})`}
                                onClick={() => setChave((c) => c + 1)}
                            >
                                Trocar
                            </button>
                        )}
                    </div>
                </div>
                <dl className="elev-saque-resumo">
                    <div>
                        <dt>Prazo para cair</dt>
                        <dd>até {dados.prazoDiasUteis} dias úteis</dd>
                    </div>
                    <div>
                        <dt>Taxa</dt>
                        <dd>{reais(dados.taxaCentavos)}</dd>
                    </div>
                    <div>
                        <dt>Você recebe</dt>
                        <dd className="elev-valor-ganho">{reais(recebe)}</dd>
                    </div>
                </dl>
                {erroServidor && <Message severity="error" text={erroServidor} className="elev-msg-bloco" />}
                {feito && (
                    <p role="status" className="elev-aporte-feito">
                        <i className={`pi ${previa ? "pi-eye" : "pi-check-circle"}`} aria-hidden="true" /> {feito}
                    </p>
                )}
                <Button label="Pedir saque" loading={enviando} className="elev-btn-light elev-btn-largo" onClick={() => void pedir()} />
                <p className="elev-muted elev-letra-miuda">
                    {dados.origem === "comissoes"
                        ? "Você pode sacar as comissões já creditadas: a parcela inicial na data do aporte e as mensais a cada mês, só de aportes com pagamento confirmado."
                        : "Você pode sacar os rendimentos já creditados. O capital de cada contrato fica disponível no vencimento."}{" "}
                    Ambiente de simulação: nenhum Pix é enviado.
                </p>
            </section>

            <div className="elev-saque-lado">
                <section className="elev-card" aria-labelledby="titulo-como-funciona">
                    <h2 className="elev-card-title" id="titulo-como-funciona">
                        Como funciona
                    </h2>
                    <ol className="elev-passos">
                        {PASSOS.map((p, i) => (
                            <li key={p.titulo}>
                                <span className={`elev-passo-num${i === 0 ? " is-ativo" : ""}`} aria-hidden="true">
                                    {i + 1}
                                </span>
                                <span>
                                    <strong>{p.titulo}</strong>
                                    <span className="elev-muted">{p.texto}</span>
                                </span>
                            </li>
                        ))}
                    </ol>
                </section>
                <MeusPedidos pedidos={dados.pedidos} />
            </div>
        </div>
    );
};

const MeusPedidos = ({ pedidos }: { pedidos: PedidoSaque[] }) => (
    <section className="elev-card" aria-labelledby="titulo-meus-pedidos">
        <h2 className="elev-card-title" id="titulo-meus-pedidos">
            Meus pedidos
        </h2>
        <DataTable value={pedidos} dataKey="id" size="small" className="elev-table" emptyMessage="Nenhum pedido de saque ainda." pt={rolavel("Tabela de pedidos de saque")}>
            <Column header="Pedido em" body={(p: PedidoSaque) => dataBr(p.criadoEm)} />
            <Column header="Valor" body={(p: PedidoSaque) => <span className="elev-forte">{reais(p.valorCentavos)}</span>} />
            <Column header="Destino" body={(p: PedidoSaque) => destinoPix(p.chavePixTipo)} />
            <Column
                header="Status"
                body={(p: PedidoSaque) => (
                    <span className="elev-saque-status">
                        <span className={`elev-pilula ${CLASSE_STATUS_SAQUE[p.status]}`}>{NOME_STATUS_SAQUE[p.status]}</span>
                        {p.motivoRecusa && <span className="elev-muted">{p.motivoRecusa}</span>}
                    </span>
                )}
            />
        </DataTable>
    </section>
);
