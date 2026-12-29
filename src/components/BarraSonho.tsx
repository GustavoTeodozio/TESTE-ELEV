import { type ReactNode, useEffect, useRef, useState } from "react";
import { api, ErroApi } from "../api/cliente";
import type { MeuSonho, Sonho } from "../api/tipos";
import { useApi } from "../api/useApi";

const SONHOS: { id: Sonho; nome: string; icone: string }[] = [
    { id: "carro", nome: "Um carro", icone: "pi pi-car" },
    { id: "moto", nome: "Uma moto", icone: "pi pi-bolt" },
    { id: "imovel", nome: "Um imóvel", icone: "pi pi-home" },
    { id: "patrimonio", nome: "Aumentar o patrimônio", icone: "pi pi-chart-line" },
];

/**
 * "Seu sonho está chegando" (Visão geral): primeiro pergunta qual é o sonho; depois mostra a barra, que cresce a cada
 * pessoa indicada com a conta ativa. A meta de cada sonho vem do servidor (server/src/modulos/conta/sonho.ts).
 */
export const BarraSonho = () => {
    const real = useApi(() => api<MeuSonho>("GET", "/conta/sonho"));
    const [escolhido, setEscolhido] = useState<MeuSonho | null>(null);
    const [trocando, setTrocando] = useState(false);
    const [salvando, setSalvando] = useState(false);
    const [erro, setErro] = useState<string | null>(null);
    const botaoTrocar = useRef<HTMLButtonElement>(null);
    const primeiraOpcao = useRef<HTMLButtonElement>(null);
    const dados = escolhido ?? real.dados;
    const perguntando = !!dados && (!dados.sonho || trocando);

    // o foco acompanha a troca entre a pergunta e a barra (só depois de um clique, nunca ao abrir a página)
    useEffect(() => {
        if (trocando) primeiraOpcao.current?.focus();
    }, [trocando]);
    useEffect(() => {
        if (escolhido) botaoTrocar.current?.focus();
    }, [escolhido]);

    const escolher = async (sonho: Sonho) => {
        setSalvando(true);
        setErro(null);
        try {
            setEscolhido(await api<MeuSonho>("PATCH", "/conta/sonho", { sonho }));
            setTrocando(false);
        } catch (e) {
            setErro(e instanceof ErroApi ? e.message : "Não foi possível salvar. Tente de novo.");
        } finally {
            setSalvando(false);
        }
    };

    if (!dados) return real.erro ? null : <div className="elev-sonho" aria-hidden="true" />;
    if (perguntando)
        return (
            <div className="elev-sonho is-pergunta" role="group" aria-labelledby="sonho-pergunta">
                <p className="elev-sonho-pergunta" id="sonho-pergunta">
                    Qual é o seu sonho?
                </p>
                <div className="elev-sonho-opcoes">
                    {SONHOS.map((s, i) => (
                        <button key={s.id} ref={i === 0 ? primeiraOpcao : undefined} type="button" className="elev-sonho-opcao" aria-pressed={dados.sonho === s.id} disabled={salvando} onClick={() => void escolher(s.id)}>
                            <i className={s.icone} aria-hidden="true" /> {s.nome}
                        </button>
                    ))}
                </div>
                {erro && (
                    <small className="elev-erro-campo" role="alert">
                        {erro}
                    </small>
                )}
            </div>
        );
    return (
        <Barra dados={dados}>
            <button ref={botaoTrocar} type="button" className="elev-link-acao-ouro" onClick={() => setTrocando(true)}>
                Trocar sonho
            </button>
        </Barra>
    );
};

const Barra = ({ dados: { sonho, indicados, meta, pct }, children }: { dados: MeuSonho; children: ReactNode }) => {
    const s = SONHOS.find((o) => o.id === sonho)!;
    // começa vazia e enche até o valor, para a pessoa ver a barra crescer
    const [largura, setLargura] = useState(0);
    useEffect(() => {
        const quadro = requestAnimationFrame(() => setLargura(pct));
        return () => cancelAnimationFrame(quadro);
    }, [pct]);
    const texto = pct >= 100 ? `Meta alcançada: ${indicados} pessoas indicadas.` : `${indicados} de ${meta} pessoas indicadas.`;
    return (
        <div className="elev-sonho">
            <div className="elev-sonho-trilho" role="progressbar" aria-label="Progresso do seu sonho" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-valuetext={`${pct}%: ${texto}`}>
                <span className="elev-sonho-cheio" style={{ width: `${largura}%` }} />
                <span className={`elev-sonho-pct${pct > 80 ? " is-dentro" : ""}`} style={pct > 80 ? undefined : { left: `${largura}%` }}>
                    {pct}%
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
