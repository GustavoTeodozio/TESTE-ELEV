import { useEffect, useRef, useState } from "react";
import type { Usuario } from "./api/tipos";
import { Button } from "primereact/button";
import { AlocacaoCard } from "./components/AlocacaoCard";
import { Assistente } from "./components/Assistente";
import { BottomNav } from "./components/BottomNav";
import { MinhaEquipe } from "./components/Equipe";
import { IconRail } from "./components/IconRail";
import { KpiRow } from "./components/KpiCard";
import { ContratosCard, KpisInvestimentos, NovoAporteCard, type NovoAporteRef } from "./components/MeusInvestimentos";
import { PageHeader } from "./components/PageHeader";
import { PatrimonioChart } from "./components/PatrimonioChart";
import { Premiacoes } from "./components/Premiacoes";
import { Simulador } from "./components/Simulador";
import { BotaoBaixarExtrato, Extrato } from "./components/Extrato";
import { PeriodToolbar, SaqueEmBreve } from "./components/Toolbar";
import { mesesDisponiveis, Rentabilidade, SeletorMes } from "./components/RentabilidadeMes";
import { useAportesDoPainel } from "./carteira";
import { AVISO_LEGAL } from "./data";
import { caminhoDe, inicioDoPerfil, type PageId, paginaDoCaminho, podeVer } from "./navegacao";
import { FundoVivo } from "./components/FundoVivo";
import { AportesRecentes } from "./components/AportesRecentes";
import { type AcaoCadastros, AdminCadastros } from "./paginas/AdminCadastros";
import { AdminRede, BotaoExportarRede } from "./paginas/AdminRede";
import { AdminComissoes, BotaoExportarPagamentos } from "./paginas/AdminComissoes";
import { navegar, useCaminho } from "./rotas";

const titulos: Record<PageId, { title: string; description: string }> = {
    overview: { title: "Visão geral", description: "Contrato de 12 meses · 3% ao mês em juros simples" },
    investimentos: { title: "Meus investimentos", description: "Seus aportes, contratos e o que cada um já rendeu." },
    rentabilidade: { title: "Rentabilidade", description: "Fechamento de cada mês e o que explica o seu resultado." },
    assistente: { title: "Assistente IA", description: "Tire dúvidas sobre sua carteira em linguagem simples." },
    equipe: { title: "Minha equipe", description: "Seu link, sua rede e o que você recebe por ela." },
    cadastros: { title: "Cadastros", description: "Analise quem chegou pelos links, aprove e vincule ao consultor captador." },
    comissoes: { title: "Comissões", description: "Quanto cada aporte gera para a rede, mês a mês." },
    simulador: { title: "Simulador", description: "Veja quanto um aporte rende em 12 meses." },
    extratos: { title: "Extratos", description: "Todas as movimentações da sua conta." },
};

const PAGINAS_INVESTIDOR: PageId[] = ["overview", "investimentos", "rentabilidade", "assistente", "extratos"];

export default function App({ usuario, onSair }: { usuario: Usuario; onSair: () => void }) {
    const { caminho } = useCaminho();
    const page = paginaDoCaminho(caminho);
    const setPage = (p: PageId) => navegar(caminhoDe(p));
    // "/" é a visão geral do investidor/consultor; o administrador começa em Cadastros
    useEffect(() => {
        if (caminho === "/" && !podeVer(usuario.perfil, "overview")) navegar(inicioDoPerfil(usuario.perfil), { substituir: true });
    }, [caminho, usuario.perfil]);
    // pedido de aporte vindo de outra página (Visão geral, Simulador): o valor sugerido, ou true
    const [pedidoAporte, setPedidoAporte] = useState<number | boolean>(false);
    const novoAporte = (valor?: number) => {
        setPage("investimentos");
        setPedidoAporte(valor ?? true);
    };
    const cartaoAporte = useRef<NovoAporteRef>(null);
    // "Invista aqui" (de qualquer página) leva ao cartão Novo aporte e põe o foco no valor
    useEffect(() => {
        if (!pedidoAporte || page !== "investimentos") return;
        const valor = typeof pedidoAporte === "number" ? pedidoAporte : undefined;
        setPedidoAporte(false);
        setTimeout(() => cartaoAporte.current?.focar(valor), 50);
    }, [pedidoAporte, page]);
    const [saque, setSaque] = useState(false);
    const [acaoCadastros, setAcaoCadastros] = useState<AcaoCadastros>(null);

    // aportes que alimentam gráfico e alocação: os reais do investidor; exemplo para admin e consultor
    const painelAportes = useAportesDoPainel(usuario.perfil);
    const capitalAportado = painelAportes.aportes.reduce((s, a) => s + a.principalCentavos, 0) / 100;
    // Rentabilidade: um mês por vez, do mês do primeiro aporte ao do último vencimento; começa no mês atual
    const faixaMeses = mesesDisponiveis(painelAportes.contratos);
    const [mesEscolhido, setMesEscolhido] = useState<number | null>(null);
    const mesRent = Math.min(Math.max(mesEscolhido ?? faixaMeses.padrao, faixaMeses.primeiro), faixaMeses.ultimo);
    const trocarPagina = (p: PageId) => setPage(p);

    return (
        <>
            <FundoVivo />
            <div className="elev-shell">
                <IconRail page={page ?? "overview"} onChange={trocarPagina} usuario={usuario} onSair={onSair} />
                <BottomNav page={page ?? "overview"} onChange={trocarPagina} usuario={usuario} onSair={onSair} />
                <main className="elev-main">
                    <p className="elev-faixa-simulacao" role="note">
                        <i className="pi pi-info-circle" aria-hidden="true" /> Modo simulação: captação, pagamentos e saques reais estão desativados.
                    </p>
                    {!page || !podeVer(usuario.perfil, page) ? (
                        caminho !== "/" && <SemAcesso existe={!!page} inicio={inicioDoPerfil(usuario.perfil)} />
                    ) : (
                    <>
                    <PageHeader
                        eyebrow={usuario.perfil === "admin" && !PAGINAS_INVESTIDOR.includes(page) ? "Administração" : page === "equipe" ? "Área do consultor" : "Área do investidor"}
                        acoes={
                            page === "investimentos" ? (
                                <>
                                    <Button label="Saque agora" icon="pi pi-arrow-down" outlined className="elev-btn-ghost elev-btn-acao" onClick={() => setSaque(true)} />
                                    {usuario.perfil === "usuario" && <Button label="Invista aqui" icon="pi pi-plus" className="elev-btn-light elev-btn-invista" onClick={() => cartaoAporte.current?.focar()} />}
                                </>
                            ) : page === "equipe" && usuario.perfil === "admin" ? (
                                <BotaoExportarRede />
                            ) : page === "comissoes" ? (
                                <BotaoExportarPagamentos />
                            ) : page === "cadastros" ? (
                                <>
                                    <Button label="Links de cadastro" icon="pi pi-link" outlined className="elev-btn-ouro elev-btn-acao" onClick={() => setAcaoCadastros("links")} />
                                    <Button label="Nova conta" icon="pi pi-plus" className="elev-btn-light elev-btn-invista" onClick={() => setAcaoCadastros("nova")} />
                                </>
                            ) : page === "extratos" ? (
                                <BotaoBaixarExtrato aportes={painelAportes.contratos} nome={usuario.nome} />
                            ) : page === "rentabilidade" ? (
                                <SeletorMes mes={mesRent} primeiro={faixaMeses.primeiro} ultimo={faixaMeses.ultimo} onMes={setMesEscolhido} />
                            ) : undefined
                        }
                        {...titulos[page]}
                        {...(page === "equipe" && usuario.perfil === "admin" ? { title: "Rede completa", description: "Todos os consultores e quem indicou quem." } : {})}
                        saudacao={page === "overview" ? `Olá, ${usuario.nome.split(/\s+/)[0]}. Seu patrimônio está crescendo.` : undefined}
                    />
                    {usuario.perfil === "admin" && PAGINAS_INVESTIDOR.includes(page) && (
                        <p className="elev-aviso-previa" role="note">
                            <i className="pi pi-eye" aria-hidden="true" /> Você está vendo a área do investidor como ela aparece para investidores e consultores, com dados de exemplo.
                        </p>
                    )}

                    {/* investidor vai direto ao "Novo aporte"; admin e consultor veem o contrato de exemplo em Meus investimentos */}
                    {page === "overview" && <PeriodToolbar onNovoAporte={usuario.perfil === "usuario" ? () => novoAporte() : () => setPage("investimentos")} />}

                    {page === "overview" && (
                        <>
                            <KpiRow aportes={painelAportes.aportes} visao />
                            <div className="elev-row elev-split elev-visao-linha">
                                <PatrimonioChart
                                    aportes={painelAportes.aportes}
                                    exemplo={painelAportes.exemplo}
                                    carregando={painelAportes.carregando}
                                    compacto
                                    titulo="Evolução do investimento"
                                    rodape={<AportesRecentes />}
                                />
                                <AlocacaoCard total={capitalAportado} />
                            </div>
                            <Premiacoes />
                        </>
                    )}

                    {page === "investimentos" && (
                        <>
                            <KpisInvestimentos aportes={painelAportes.contratos} />
                            <div className="elev-row elev-investimentos-linha">
                                <ContratosCard aportes={painelAportes.contratos} carregando={painelAportes.carregando} erro={painelAportes.erro} />
                                {usuario.perfil === "usuario" && (
                                    <NovoAporteCard ref={cartaoAporte} consultor={painelAportes.consultor} onSalvo={() => void painelAportes.recarregar()} />
                                )}
                            </div>
                            {painelAportes.exemplo && <p className="elev-muted elev-letra-miuda">Contrato de exemplo: só investidores registram aportes.</p>}
                        </>
                    )}

                    {page === "rentabilidade" && <Rentabilidade aportes={painelAportes.contratos} mes={mesRent} />}

                    {page === "assistente" && <AssistenteEmBreve />}

                    {page === "equipe" && (usuario.perfil === "admin" ? <AdminRede /> : <MinhaEquipe usuario={usuario} />)}

                    {page === "cadastros" && <AdminCadastros usuario={usuario} acao={acaoCadastros} onAcao={setAcaoCadastros} />}

                    {page === "comissoes" && <AdminComissoes />}

                    {page === "simulador" && <Simulador onInvestir={usuario.perfil === "usuario" ? novoAporte : undefined} />}

                    {page === "extratos" && <Extrato aportes={painelAportes.contratos} carregando={painelAportes.carregando} />}

                    </>
                    )}

                    <SaqueEmBreve visivel={saque} onFechar={() => setSaque(false)} />
                    <p className="elev-legal">{AVISO_LEGAL}</p>

                </main>
            </div>
        </>
    );
}

/** Assistente com IA bloqueado: a conversa de exemplo fica desfocada ao fundo, sem foco nem leitura. */
const AssistenteEmBreve = () => (
    <div className="elev-em-breve">
        <div className="elev-em-breve-fundo" aria-hidden="true" inert>
            <Assistente pergunta={{ texto: "Por que novembro rendeu mais?", n: 1 }} onPerguntaAtendida={() => undefined} onAbrirFonte={() => undefined} />
        </div>
        <section className="elev-em-breve-cartao" aria-labelledby="titulo-em-breve">
            <span className="elev-em-breve-icone" aria-hidden="true">
                <i className="pi pi-lock" />
            </span>
            <span className="elev-selo-ouro">Em breve</span>
            <h2 id="titulo-em-breve">Assistente com IA</h2>
            <p className="elev-muted">Em breve você vai poder tirar dúvidas sobre sua carteira, seus contratos e seu rendimento em linguagem simples.</p>
        </section>
    </div>
);

/** Rota inexistente, ou que o perfil não pode abrir (ex.: investidor em /equipe). */
const SemAcesso = ({ existe, inicio }: { existe: boolean; inicio: string }) => (
    <section className="elev-card elev-sem-acesso" aria-labelledby="sem-acesso-titulo">
        <i className={`pi ${existe ? "pi-lock" : "pi-compass"}`} aria-hidden="true" />
        <h1 id="sem-acesso-titulo">{existe ? "Acesso restrito" : "Página não encontrada"}</h1>
        <p className="elev-muted">{existe ? "Seu perfil não tem acesso a esta área." : "O endereço aberto não existe."}</p>
        <Button label="Ir para o início" icon="pi pi-home" className="elev-btn-light" onClick={() => navegar(inicio)} />
    </section>
);
