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

/** O que o admin vê: a mesma tela, zerada, sem chave Pix nem pedidos, e sem registrar nada. */
const PREVIA: MeuSaque = {
    rendimentosCentavos: 0,
    capitalLiberadoCentavos: 0,
    sacadoCentavos: 0,
    disponivelCentavos: 0,
    prazoDiasUteis: 2,
    taxaCentavos: 0,
    minimoCentavos: 100_00,
    chaves: [],
    pedidos: [],
};

const PASSOS = [
    { titulo: "Você pede o saque", texto: "O valor sai do disponível na hora." },
    { titulo: "O financeiro confere", texto: "O operador financeiro aprova o pagamento." },
    { titulo: "O dinheiro cai na sua conta", texto: "Você recebe o comprovante no extrato." },
];

/**
 * Tela "Saque agora": o investidor pede o saque dos rendimentos creditados, do capital dos contratos vencidos e
 * das comissões já liberadas (perfil único). `previa` (admin): tela zerada, sem registrar.
 */
export const SaqueAgora = ({ previa }: { previa: boolean }) => {
    const real = useApi(() => (previa ? Promise.resolve(PREVIA) : api<MeuSaque>("GET", "/saques")), [previa]);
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
    const escolhida = dados.chaves.length ? dados.chaves[chave % dados.chaves.length] : undefined;
    const minimo = (dados.minimoCentavos ?? 0) / 100;
    const aberto = !!dados.temPedidoAberto;
    const erro =
        !valor || valor <= 0
            ? "Informe o valor do saque."
            : valor < minimo
              ? `O saque mínimo é de ${reais(dados.minimoCentavos ?? 0)}.`
              : valor > disponivel
                ? "O valor passa do disponível para saque."
                : "";
    const mostrarErro = tentou && !!erro;
    const recebe = Math.max(0, (valor ?? 0) * 100 - dados.taxaCentavos);

    const pedir = async () => {
        setTentou(true);
        setFeito(null);
        setErroServidor(null);
        if (erro || !valor) return document.getElementById("saque-valor")?.focus();
        if (previa) {
            setFeito(`Prévia: um saque de ${reais(Math.round(valor * 100))} entraria na fila do financeiro. Só investidores pedem saque.`);
            return;
        }
        setEnviando(true);
        try {
            await api("POST", "/saques", { valorCentavos: Math.round(valor * 100), chavePix: escolhida?.tipo });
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
                {aberto && (
                    <Message
                        severity="info"
                        className="elev-msg-bloco"
                        text="Você já tem um pedido de saque em andamento. Quando ele for pago (ou recusado), você pode pedir outro."
                    />
                )}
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
                        {escolhida ? (
                            <div>
                                <strong>Pix — chave {escolhida.tipo === "cpf" ? "CPF" : "e-mail"}</strong>
                                <span className="elev-muted">{escolhida.mascara} · em seu nome</span>
                            </div>
                        ) : (
                            <span className="elev-muted">Nenhuma chave Pix cadastrada.</span>
                        )}
                        {escolhida && dados.chaves.length > 1 && (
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
                        <dt>Saque mínimo</dt>
                        <dd>{reais(dados.minimoCentavos ?? 0)}</dd>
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
                <Button label="Pedir saque" loading={enviando} disabled={aberto && !previa} className="elev-btn-light elev-btn-largo" onClick={() => void pedir()} />
                <p className="elev-muted elev-letra-miuda">
                    Você pode sacar os rendimentos já creditados e as comissões liberadas pela ELEV. O capital de cada contrato fica disponível no vencimento.{" "}
                    O Pix é feito pela ELEV depois que o pedido é aprovado.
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
