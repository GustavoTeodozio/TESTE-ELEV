import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "primereact/button";
import { api, ErroApi, reais } from "../api/cliente";
import type { MeuSonho, Sonho } from "../api/tipos";
import { useApi } from "../api/useApi";
import { CamposSonho, SONHOS } from "./CamposSonho";

/**
 * "Seu sonho está chegando" (Visão geral): a pessoa diz qual é o sonho e quanto ele custa; a barra mostra quanto
 * desse valor ela já aportou (só aportes confirmados). As contas vêm do servidor (server/src/modulos/conta/sonho.ts).
 */
export const BarraSonho = () => {
    const real = useApi(() => api<MeuSonho>("GET", "/conta/sonho"));
    const [salvo, setSalvo] = useState<MeuSonho | null>(null);
    const [mudando, setMudando] = useState(false);
    const botaoMudar = useRef<HTMLButtonElement>(null);
    const voltarFoco = useRef(false);
    const dados = salvo ?? real.dados;

    // depois de salvar ou cancelar, o foco volta para o botão que abriu a pergunta
    useEffect(() => {
        if (mudando || !voltarFoco.current) return;
        voltarFoco.current = false;
        botaoMudar.current?.focus();
    }, [mudando, salvo]);

    if (!dados) return real.erro ? null : <div className="elev-sonho" aria-hidden="true" />;
    if (mudando || !dados.sonho || !dados.valorCentavos)
        return (
            <Pergunta
                atual={dados}
                onSalvo={(s) => {
                    voltarFoco.current = true;
                    setSalvo(s);
                    setMudando(false);
                }}
                onCancelar={
                    mudando
                        ? () => {
                              voltarFoco.current = true;
                              setMudando(false);
                          }
                        : undefined
                }
            />
        );
    return (
        <Barra sonho={dados.sonho} valor={dados.valorCentavos} aportado={dados.aportadoCentavos} pct={dados.pct}>
            <button ref={botaoMudar} type="button" className="elev-link-acao-ouro" onClick={() => setMudando(true)}>
                Mudar sonho
            </button>
        </Barra>
    );
};

const Pergunta = ({ atual, onSalvo, onCancelar }: { atual: MeuSonho; onSalvo: (s: MeuSonho) => void; onCancelar?: () => void }) => {
    const [sonho, setSonho] = useState<Sonho | null>(atual.sonho);
    const [valor, setValor] = useState<number | null>(atual.valorCentavos ? atual.valorCentavos / 100 : null);
    const [salvando, setSalvando] = useState(false);
    const [erro, setErro] = useState<string | null>(null);
    const campo = useRef<HTMLInputElement>(null);

    const salvar = async (e: FormEvent) => {
        e.preventDefault();
        if (!valor) {
            setErro("Informe o valor do seu sonho.");
            return campo.current?.focus();
        }
        setSalvando(true);
        setErro(null);
        try {
            onSalvo(await api<MeuSonho>("PATCH", "/conta/sonho", { sonho, valorCentavos: Math.round(valor * 100) }));
        } catch (err) {
            setErro(err instanceof ErroApi ? (Object.values(err.campos)[0] ?? err.message) : "Não foi possível salvar. Tente de novo.");
            setSalvando(false);
        }
    };

    return (
        <form className="elev-sonho is-pergunta" onSubmit={salvar} noValidate>
            <CamposSonho
                sonho={sonho}
                valor={valor}
                onSonho={(s) => {
                    setSonho(s);
                    setErro(null);
                }}
                onValor={setValor}
                erro={erro}
                campoRef={campo}
            >
                <Button type="submit" label="Salvar" className="elev-btn-light" loading={salvando} />
                {onCancelar && <Button type="button" label="Cancelar" outlined className="elev-btn-ghost" onClick={onCancelar} />}
            </CamposSonho>
        </form>
    );
};

const Barra = ({ sonho, valor, aportado, pct, children }: { sonho: Sonho; valor: number; aportado: number; pct: number; children: ReactNode }) => {
    const s = SONHOS.find((o) => o.id === sonho)!;
    // começa vazia e enche até o valor, para a pessoa ver a barra crescer
    const [largura, setLargura] = useState(0);
    useEffect(() => {
        const quadro = requestAnimationFrame(() => setLargura(pct));
        return () => cancelAnimationFrame(quadro);
    }, [pct]);
    const rotulo = `${pct.toLocaleString("pt-BR")}%`;
    const texto = `${reais(aportado)} aportados de ${reais(valor)}`;
    return (
        <div className="elev-sonho">
            <div className="elev-sonho-trilho" role="progressbar" aria-label="Progresso do seu sonho" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-valuetext={`${rotulo}: ${texto}`}>
                <span className="elev-sonho-cheio" style={{ width: `${largura}%` }} />
                <span className={`elev-sonho-pct${pct > 80 ? " is-dentro" : ""}`} style={pct > 80 ? undefined : { left: `${largura}%` }}>
                    {rotulo}
                </span>
            </div>
            <div className="elev-sonho-rodape">
                <p className="elev-muted">
                    <i className={s.icone} aria-hidden="true" /> <strong>{s.nome}</strong> · {texto}
                </p>
                {children}
            </div>
        </div>
    );
};
