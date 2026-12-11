import { type FormEvent, useEffect, useState } from "react";
import { Button } from "primereact/button";
import { Dialog } from "primereact/dialog";
import { Dropdown } from "primereact/dropdown";
import { InputNumber } from "primereact/inputnumber";
import { InputText } from "primereact/inputtext";
import { InputTextarea } from "primereact/inputtextarea";
import { Message } from "primereact/message";
import { Skeleton } from "primereact/skeleton";
import { api, ErroApi, reais } from "../api/cliente";
import { useApi } from "../api/useApi";
import { KpiCard } from "../components/KpiCard";
import { LoteIcone } from "../components/LoteIcone";
import { cicloBr, type Lote, pctLote, type TipoLote, TIPOS_LOTE } from "../lotes";

/*
 * Admin — Lotes da carteira (tela 18): os lotes que o investidor vê no cartão "Carteira".
 * Os percentuais dos lotes abertos de um ciclo precisam somar 100% para aparecer ao investidor.
 */

type DadosLotes = {
    ciclo: string;
    ciclos: string[];
    lotes: Lote[];
    resumo: { abertos: number; somaBps: number; capitalAtivoCentavos: number; proximoCiclo: string };
};

const TIPOS = (Object.keys(TIPOS_LOTE) as TipoLote[]).map((t) => ({ value: t, label: `${TIPOS_LOTE[t].rotulo} (${t})` }));
/** "12/2026" → "2026-12" (ou null se inválido) */
const cicloDeBr = (v: string) => {
    const m = /^(0[1-9]|1[0-2])\/(\d{4})$/.exec(v.trim());
    return m ? `${m[2]}-${m[1]}` : null;
};
const mascararCiclo = (v: string) => {
    const d = v.replace(/\D/g, "").slice(0, 6);
    return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
};
const codigo = (tipo: TipoLote, ciclo: string | null) => (ciclo ? `LOTE ${tipo} ${ciclo.slice(5, 7)}${ciclo.slice(2, 4)}` : "—");

export const AdminLotes = () => {
    const [ciclo, setCiclo] = useState<string | undefined>(undefined);
    const dados = useApi(() => api<DadosLotes>("GET", `/admin/lotes${ciclo ? `?ciclo=${ciclo}` : ""}`), [ciclo]);
    const d = dados.dados;
    const r = d?.resumo;
    const falta = r ? 10_000 - r.somaBps : 0;

    return (
        <>
            <section aria-label="Indicadores dos lotes" className="elev-row elev-kpis elev-kpis-visao elev-kpis-lotes">
                <KpiCard label="Lotes abertos" value={r ? String(r.abertos) : "…"} icon="pi pi-box" contexto={d ? `ciclo ${cicloBr(d.ciclo)}` : undefined} />
                <KpiCard
                    label="Soma da carteira"
                    value={r ? pctLote(r.somaBps) : "…"}
                    icon="pi pi-chart-pie"
                    tone={falta === 0 ? "green" : undefined}
                    contexto={!r ? undefined : falta === 0 ? "fecha certinho" : falta > 0 ? `faltam ${pctLote(falta)}` : `passou ${pctLote(-falta)}`}
                />
                <KpiCard label="Capital alocado" value={r ? reais(r.capitalAtivoCentavos) : "…"} icon="pi pi-wallet" contexto="carteira coletiva" />
                <KpiCard label="Próximo ciclo" value={r ? cicloBr(r.proximoCiclo) : "…"} icon="pi pi-calendar" contexto="novos lotes" />
            </section>

            <div className="elev-row elev-lotes-linha">
                {dados.erro ? (
                    <Message severity="error" text={dados.erro} />
                ) : !d ? (
                    <Skeleton height="420px" />
                ) : (
                    <LotesDoCiclo dados={d} onCiclo={setCiclo} onMudou={dados.recarregar} />
                )}
                <NovoLote
                    cicloInicial={d?.ciclo}
                    onCriado={async (c) => {
                        if (c === d?.ciclo) await dados.recarregar();
                        else setCiclo(c);
                    }}
                />
            </div>
        </>
    );
};

const LotesDoCiclo = ({ dados, onCiclo, onMudou }: { dados: DadosLotes; onCiclo: (c: string) => void; onMudou: () => Promise<void> }) => {
    const [pcts, setPcts] = useState<Record<string, number | null>>({});
    const [status, setStatus] = useState<{ ok: boolean; texto: string } | null>(null);
    const [salvando, setSalvando] = useState(false);
    const [editando, setEditando] = useState<Lote | null>(null);
    // ao trocar de ciclo ou recarregar, os campos voltam aos percentuais salvos
    useEffect(() => setPcts(Object.fromEntries(dados.lotes.map((l) => [l.id, l.percentualBps / 100]))), [dados]);

    const abertos = dados.lotes.filter((l) => l.status === "aberto");
    const soma = abertos.reduce((s, l) => s + Math.round((pcts[l.id] ?? 0) * 100), 0);
    const capital = dados.resumo.capitalAtivoCentavos;

    const salvar = async () => {
        setStatus(null);
        if (soma !== 10_000) return setStatus({ ok: false, texto: `A soma precisa dar 100% (está em ${pctLote(soma)}).` });
        setSalvando(true);
        try {
            await api("POST", "/admin/lotes/percentuais", { ciclo: dados.ciclo, itens: abertos.map((l) => ({ id: l.id, percentualBps: Math.round((pcts[l.id] ?? 0) * 100) })) });
            await onMudou();
            setStatus({ ok: true, texto: "Percentuais salvos. O investidor já vê a carteira nova." });
        } catch (e) {
            setStatus({ ok: false, texto: e instanceof ErroApi ? (Object.values(e.campos)[0] ?? e.message) : "Não foi possível salvar." });
        } finally {
            setSalvando(false);
        }
    };

    return (
        <section className="elev-card elev-lotes-ciclo" aria-labelledby="titulo-lotes-ciclo">
            <div className="elev-card-head elev-lotes-head">
                <h2 className="elev-card-title" id="titulo-lotes-ciclo">
                    Lotes do ciclo
                </h2>
                <div className="elev-lotes-ciclo-escolha">
                    <label htmlFor="lotes-ciclo">Ciclo</label>
                    <Dropdown inputId="lotes-ciclo" value={dados.ciclo} options={dados.ciclos.map((c) => ({ value: c, label: cicloBr(c) }))} onChange={(e) => onCiclo(e.value)} pt={{ select: { "aria-hidden": true }, trigger: { "aria-hidden": true } } as object} />
                </div>
            </div>
            <p className="elev-muted elev-letra-miuda" style={{ margin: 0 }}>
                A soma dos lotes abertos precisa dar 100%. Só então o investidor vê a carteira do ciclo.
            </p>
            {abertos.length > 0 && (
                <div className="elev-lotes-barra" aria-hidden="true">
                    {abertos.map((l) => (
                        <span key={l.id} style={{ flexGrow: Math.max(pcts[l.id] ?? 0, 0), background: TIPOS_LOTE[l.tipo].cor }} />
                    ))}
                </div>
            )}
            {dados.lotes.length === 0 ? (
                <p className="elev-muted">Nenhum lote neste ciclo. Abra o primeiro no cartão ao lado.</p>
            ) : (
                <ul className="elev-lotes-admin">
                    {dados.lotes.map((l) => (
                        <li key={l.id} className={`elev-lote-admin${l.status === "fechado" ? " is-fechado" : ""}`}>
                            <span className="elev-lote-icone" aria-hidden="true">
                                <LoteIcone lote={l.codigo} />
                            </span>
                            <span className="elev-lote-admin-nome">
                                <strong>
                                    <span className="elev-lote-cor" style={{ background: TIPOS_LOTE[l.tipo].cor }} aria-hidden="true" />
                                    {l.codigo}
                                </strong>
                                <span className="elev-muted">
                                    {l.rotulo} · {reais(Math.round((capital * l.percentualBps) / 10_000))} alocado
                                </span>
                            </span>
                            <span className="elev-lote-admin-pct">
                                <label htmlFor={`lote-pct-${l.id}`}>% da carteira</label>
                                <InputNumber
                                    inputId={`lote-pct-${l.id}`}
                                    value={pcts[l.id] ?? null}
                                    onValueChange={(e) => setPcts((x) => ({ ...x, [l.id]: e.value ?? null }))}
                                    min={0}
                                    max={100}
                                    maxFractionDigits={2}
                                    locale="pt-BR"
                                    disabled={l.status === "fechado"}
                                    pt={{ input: { root: { "aria-label": `Percentual do ${l.codigo}` } } } as object}
                                />
                            </span>
                            <span className={`elev-pilula ${l.status === "aberto" ? "is-ativo" : "is-erro"}`}>{l.status === "aberto" ? "Aberto" : "Fechado"}</span>
                            <Button label="Editar" outlined size="small" className="elev-btn-acao" aria-label={`Editar ${l.codigo}`} onClick={() => setEditando(l)} />
                        </li>
                    ))}
                </ul>
            )}
            {abertos.length > 0 && (
                <div className="elev-lotes-rodape">
                    <span className={soma === 10_000 ? "elev-valor-ganho" : "elev-erro-campo"} aria-live="polite">
                        Soma: {pctLote(soma)}
                    </span>
                    <Button label="Salvar percentuais" className="elev-btn-neon" loading={salvando} onClick={() => void salvar()} />
                </div>
            )}
            {status && (
                <p role="status" className={status.ok ? "elev-aporte-feito" : "elev-erro-campo"} style={{ margin: 0 }}>
                    {status.texto}
                </p>
            )}
            {editando && (
                <EditarLote
                    lote={editando}
                    onFechar={() => setEditando(null)}
                    onSalvo={async () => {
                        setEditando(null);
                        await onMudou();
                    }}
                />
            )}
        </section>
    );
};

const NovoLote = ({ cicloInicial, onCriado }: { cicloInicial?: string; onCriado: (ciclo: string) => Promise<void> }) => {
    const [tipo, setTipo] = useState<TipoLote>("AU");
    const [cicloTexto, setCicloTexto] = useState("");
    const [descricao, setDescricao] = useState("");
    const [erros, setErros] = useState<Record<string, string>>({});
    const [status, setStatus] = useState<{ ok: boolean; texto: string } | null>(null);
    const [enviando, setEnviando] = useState(false);
    useEffect(() => {
        if (cicloInicial && !cicloTexto) setCicloTexto(cicloBr(cicloInicial));
    }, [cicloInicial, cicloTexto]);
    const ciclo = cicloDeBr(cicloTexto);

    const criar = async (e: FormEvent) => {
        e.preventDefault();
        setStatus(null);
        if (!ciclo) {
            setErros({ ciclo: "Informe o ciclo no formato MM/AAAA." });
            document.getElementById("lote-ciclo")?.focus();
            return;
        }
        setEnviando(true);
        try {
            const novo = await api<Lote>("POST", "/admin/lotes", { tipo, ciclo, descricao });
            setErros({});
            setDescricao("");
            setStatus({ ok: true, texto: `${novo.codigo} aberto com 0%. Ajuste os percentuais do ciclo.` });
            await onCriado(ciclo);
        } catch (err) {
            if (err instanceof ErroApi) {
                setErros(err.campos);
                setStatus({ ok: false, texto: err.message });
            } else setStatus({ ok: false, texto: "Não foi possível criar o lote." });
        } finally {
            setEnviando(false);
        }
    };

    return (
        <section className="elev-card elev-lote-novo" aria-labelledby="titulo-novo-lote">
            <p className="elev-saque-eyebrow elev-lote-novo-eyebrow">Novo lote</p>
            <h2 className="elev-card-title" id="titulo-novo-lote">
                Abrir lote
            </h2>
            <form onSubmit={criar} noValidate className="elev-lote-novo-form">
                <div className="elev-field">
                    <label htmlFor="lote-tipo">Tipo de ativo</label>
                    <Dropdown inputId="lote-tipo" value={tipo} options={TIPOS} onChange={(e) => setTipo(e.value)} pt={{ select: { "aria-hidden": true }, trigger: { "aria-hidden": true } } as object} />
                </div>
                <div className="elev-field">
                    <label htmlFor="lote-ciclo">Ciclo</label>
                    <InputText
                        id="lote-ciclo"
                        value={cicloTexto}
                        inputMode="numeric"
                        placeholder="MM/AAAA"
                        onChange={(e) => setCicloTexto(mascararCiclo(e.target.value))}
                        invalid={!!erros.ciclo}
                        aria-invalid={!!erros.ciclo || undefined}
                        aria-describedby={erros.ciclo ? "lote-ciclo-erro" : undefined}
                    />
                    {erros.ciclo && (
                        <small id="lote-ciclo-erro" className="elev-erro-campo">
                            {erros.ciclo}
                        </small>
                    )}
                </div>
                <div className="elev-field">
                    <label htmlFor="lote-codigo">Código gerado</label>
                    <InputText id="lote-codigo" value={codigo(tipo, ciclo)} readOnly className="elev-lote-codigo" />
                </div>
                <div className="elev-field">
                    <label htmlFor="lote-descricao">Descrição para o investidor</label>
                    <InputTextarea id="lote-descricao" value={descricao} onChange={(e) => setDescricao(e.target.value)} rows={3} autoResize maxLength={280} placeholder="O que este lote representa" />
                </div>
                {status && (
                    <p role="status" className={status.ok ? "elev-aporte-feito" : "elev-erro-campo"} style={{ margin: 0 }}>
                        {status.texto}
                    </p>
                )}
                <Button type="submit" label="Criar lote" outlined loading={enviando} className="elev-btn-ouro elev-btn-largo" />
            </form>
        </section>
    );
};

const EditarLote = ({ lote, onFechar, onSalvo }: { lote: Lote; onFechar: () => void; onSalvo: () => Promise<void> }) => {
    const [descricao, setDescricao] = useState(lote.descricao ?? "");
    const [status, setStatus] = useState<Lote["status"]>(lote.status);
    const [erro, setErro] = useState<string | null>(null);
    const [enviando, setEnviando] = useState(false);
    const enviar = async (e: FormEvent) => {
        e.preventDefault();
        setEnviando(true);
        try {
            await api("PATCH", `/admin/lotes/${lote.id}`, { descricao, status });
            await onSalvo();
        } catch (err) {
            setErro(err instanceof ErroApi ? err.message : "Não foi possível salvar.");
        } finally {
            setEnviando(false);
        }
    };
    return (
        <Dialog visible onHide={onFechar} header={`Editar ${lote.codigo}`} className="elev-dialog" style={{ width: "min(480px, 94vw)" }}>
            <form onSubmit={enviar} noValidate>
                <div className="elev-field">
                    <label htmlFor="lote-editar-descricao">Descrição para o investidor</label>
                    <InputTextarea id="lote-editar-descricao" value={descricao} onChange={(e) => setDescricao(e.target.value)} rows={3} autoResize maxLength={280} />
                </div>
                <div className="elev-field" style={{ marginTop: 14 }}>
                    <label htmlFor="lote-editar-status">Status</label>
                    <Dropdown
                        inputId="lote-editar-status"
                        value={status}
                        options={[
                            { value: "aberto", label: "Aberto" },
                            { value: "fechado", label: "Fechado" },
                        ]}
                        onChange={(e) => setStatus(e.value)}
                        pt={{ select: { "aria-hidden": true }, trigger: { "aria-hidden": true } } as object}
                    />
                    {status === "fechado" && lote.status === "aberto" && <small className="elev-muted">Fechar zera o percentual deste lote: redistribua entre os outros para a soma voltar a 100%.</small>}
                </div>
                {erro && <Message severity="error" text={erro} className="elev-msg-bloco" />}
                <div className="elev-botoes">
                    <Button type="button" label="Voltar" text onClick={onFechar} />
                    <Button type="submit" label="Salvar" loading={enviando} className="elev-btn-neon" />
                </div>
            </form>
        </Dialog>
    );
};
