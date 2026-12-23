import { useCallback, useEffect, useRef, useState } from "react";
import type { Usuario } from "./api/tipos";
import { Button } from "primereact/button";
import { AlocacaoCard } from "./components/AlocacaoCard";
import { Assistente } from "./components/Assistente";
import { BottomNav } from "./components/BottomNav";
import { LinkNaVisao } from "./components/CartaoIndicacao";
import { MinhaEquipe } from "./components/Equipe";
import { IconRail } from "./components/IconRail";
import { KpiRow } from "./components/KpiCard";
import { ContratosCard, KpisInvestimentos, NovoAporteCard, type NovoAporteRef, RetornoPagamento } from "./components/MeusInvestimentos";
import { PageHeader } from "./components/PageHeader";
import { PatrimonioChart } from "./components/PatrimonioChart";
import { Simulador } from "./components/Simulador";
import { BotaoBaixarExtrato, Extrato } from "./components/Extrato";
import { SaqueAgora } from "./components/SaqueAgora";
import { PeriodToolbar } from "./components/Toolbar";
import { mesesDisponiveis, Rentabilidade, SeletorMes } from "./components/RentabilidadeMes";
import { useAportesDoPainel } from "./carteira";
import { AVISO_LEGAL } from "./data";
import { caminhoDe, inicioDoPerfil, type PageId, paginaDoCaminho, podeVer } from "./navegacao";
import { FundoVivo } from "./components/FundoVivo";
import { type AcaoCadastros, AdminCadastros } from "./paginas/AdminCadastros";
import { AdminRede, BotaoExportarRede } from "./paginas/AdminRede";
import { AdminSaques, BotaoExportarFila } from "./paginas/AdminSaques";
import { Configuracoes } from "./paginas/Configuracoes";
import { AdminLotes } from "./paginas/AdminLotes";
import { AdminComissoes, BotaoExportarPagamentos } from "./paginas/AdminComissoes";
import { navegar, useCaminho } from "./rotas";

const titulos: Record<PageId, { title: string; description: string }> = {
    overview: { title: "Visão geral", description: "Contrato de 12 meses · 3% ao mês em juros simples" },
    investimentos: { title: "Meus investimentos", description: "Seus aportes, contratos e o que cada um já rendeu." },
    rentabilidade: { title: "Rentabilidade", description: "Fechamento de cada mês e o que explica o seu resultado." },
    assistente: { title: "Assistente IA", description: "Tire dúvidas sobre sua carteira em linguagem simples." },
    carta: { title: "Carta fiança", description: "O documento emitido pela seguradora, para baixar aqui." },
    equipe: { title: "Minha equipe", description: "Seu link, sua rede e o que você recebe por ela." },
    cadastros: { title: "Cadastros", description: "Analise quem chegou pelos links, aprove e vincule ao executivo." },
    comissoes: { title: "Comissões", description: "Quanto cada aporte gera para a rede, mês a mês." },
    simulador: { title: "Simulador", description: "Veja quanto um aporte rende em 12 meses." },
    extratos: { title: "Extratos", description: "Todas as movimentações da sua conta." },
    saque: { title: "Saque agora", description: "Resgate seus rendimentos de forma simples." },
    saques: { title: "Saques", description: "Pedidos de saque, vencimentos e pagamentos de comissão." },
    configuracoes: { title: "Configurações", description: "Dados, segurança, recebimento e notificações." },
    lotes: { title: "Lotes da carteira", description: "Os lotes que o investidor vê na carteira." },
};

const PAGINAS_INVESTIDOR: PageId[] = ["overview", "investimentos", "rentabilidade", "assistente", "extratos", "saque"];

export default function App({ usuario, onSair }: { usuario: Usuario; onSair: () => void }) {
    const { caminho } = useCaminho();
    const page = paginaDoCaminho(caminho);
    const setPage = (p: PageId) => navegar(caminhoDe(p));
    // "Saque agora" não tem item próprio no menu: fica marcado "Meus investimentos", de onde se chega a ele
    const itemDoMenu: PageId = page === "saque" ? "investimentos" : (page ?? "overview");
    // "/" é a visão geral do investidor; o administrador começa em Cadastros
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
    const [acaoCadastros, setAcaoCadastros] = useState<AcaoCadastros>(null);

    // aportes que alimentam as telas do investidor: os da própria conta (o admin também investe)
    const painelAportes = useAportesDoPainel(usuario.perfil);
    const recarregarAportes = useCallback(() => void painelAportes.recarregar(), [painelAportes.recarregar]);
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
                <IconRail page={itemDoMenu} onChange={trocarPagina} usuario={usuario} onSair={onSair} />
                <BottomNav page={itemDoMenu} onChange={trocarPagina} usuario={usuario} onSair={onSair} />
                <main className="elev-main">
                    {!page || !podeVer(usuario.perfil, page) ? (
                        caminho !== "/" && <SemAcesso existe={!!page} inicio={inicioDoPerfil(usuario.perfil)} />
                    ) : (
                    <>
                    <PageHeader
                        eyebrow={page === "configuracoes" ? "Sua conta" : usuario.perfil === "admin" && !PAGINAS_INVESTIDOR.includes(page) ? "Administração" : "Área do investidor"}
                        acoes={
                            page === "investimentos" ? (
                                <>
                                    <Button label="Saque agora" icon="pi pi-arrow-down" outlined className="elev-btn-ghost elev-btn-acao" onClick={() => setPage("saque")} />
                                    <Button label="Invista aqui" icon="pi pi-plus" className="elev-btn-light elev-btn-invista" onClick={() => cartaoAporte.current?.focar()} />
                                </>
                            ) : page === "equipe" && usuario.perfil === "admin" ? (
                                <BotaoExportarRede />
                            ) : page === "equipe" ? (
                                <Button label="Sacar comissões" icon="pi pi-arrow-down" outlined className="elev-btn-ghost elev-btn-acao" onClick={() => setPage("saque")} />
                            ) : page === "saques" ? (
                                <BotaoExportarFila />
                            ) : page === "comissoes" ? (
                                <BotaoExportarPagamentos />
                            ) : page === "cadastros" ? (
                                <>
                                    <Button label="Links de cadastro" icon="pi pi-link" outlined className="elev-btn-ouro elev-btn-acao" onClick={() => setAcaoCadastros("links")} />
                                    <Button label="Nova conta" icon="pi pi-plus" className="elev-btn-light elev-btn-invista" onClick={() => setAcaoCadastros("nova")} />
                                </>
                            ) : page === "extratos" ? (
                                <BotaoBaixarExtrato aportes={painelAportes.contratos} nome={usuario.nome} perfil={usuario.perfil} />
                            ) : page === "rentabilidade" ? (
                                <SeletorMes mes={mesRent} primeiro={faixaMeses.primeiro} ultimo={faixaMeses.ultimo} onMes={setMesEscolhido} />
                            ) : undefined
                        }
                        {...titulos[page]}
                        {...(page === "equipe" && usuario.perfil === "admin" ? { title: "Rede completa", description: "Todas as contas e quem indicou quem." } : {})}
                        saudacao={page === "overview" ? `Olá, ${usuario.nome.split(/\s+/)[0]}. Seu patrimônio está crescendo.` : undefined}
                    />
                    {usuario.perfil === "admin" && PAGINAS_INVESTIDOR.includes(page) && (
                        <p className="elev-aviso-previa" role="note">
                            <i className="pi pi-info-circle" aria-hidden="true" /> Esta é a sua área de investidor: aqui aparecem só os aportes da sua própria conta. O saque pela conta de administrador ainda não está disponível.
                        </p>
                    )}

                    {/* todos vão ao "Novo aporte"; para o admin o cartão é só uma prévia */}
                    {page === "overview" && <PeriodToolbar onNovoAporte={() => novoAporte()} onSaque={() => setPage("saque")} />}

                    {page === "overview" && (
                        <>
                            {/* os 4 cards do topo: os aportes da própria conta */}
                            <KpiRow aportes={painelAportes.aportes} visao />
                            <LinkNaVisao usuario={usuario} />
                            <div className="elev-row elev-split elev-visao-linha">
                                <PatrimonioChart
                                    aportes={painelAportes.aportes}
                                    carregando={painelAportes.carregando}
                                    compacto
                                    titulo="Evolução do investimento"
                                />
                                <AlocacaoCard total={capitalAportado} />
                            </div>
                        </>
                    )}

                    {page === "investimentos" && (
                        <>
                            <RetornoPagamento onConferido={recarregarAportes} />
                            <KpisInvestimentos aportes={painelAportes.contratos} />
                            <div className="elev-row elev-investimentos-linha">
                                <ContratosCard
                                    aportes={painelAportes.todos}
                                    carregando={painelAportes.carregando}
                                    erro={painelAportes.erro}
                                    pagamentoOnline={painelAportes.pagamentoOnline}
                                />
                                <NovoAporteCard
                                    ref={cartaoAporte}
                                    consultor={painelAportes.consultor}
                                    paraMim={usuario.perfil === "admin"}
                                    pagamentoOnline={painelAportes.pagamentoOnline}
                                    onSalvo={() => void painelAportes.recarregar()}
                                />
                            </div>
                        </>
                    )}

                    {page === "rentabilidade" && <Rentabilidade aportes={painelAportes.contratos} mes={mesRent} />}

                    {page === "assistente" && <AssistenteEmBreve />}

                    {page === "carta" && <CartaFiancaEmBreve />}

                    {page === "equipe" && (usuario.perfil === "admin" ? <AdminRede /> : <MinhaEquipe usuario={usuario} />)}

                    {page === "cadastros" && <AdminCadastros usuario={usuario} acao={acaoCadastros} onAcao={setAcaoCadastros} />}

                    {page === "comissoes" && <AdminComissoes />}

                    {page === "saques" && <AdminSaques />}

                    {page === "configuracoes" && <Configuracoes />}

                    {page === "lotes" && <AdminLotes />}

                    {page === "saque" && <SaqueAgora previa={usuario.perfil === "admin"} />}

                    {page === "simulador" && <Simulador onInvestir={novoAporte} />}

                    {page === "extratos" && <Extrato aportes={painelAportes.contratos} carregando={painelAportes.carregando} perfil={usuario.perfil} />}

                    </>
                    )}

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

/** Carta fiança bloqueada: só o aviso de quando ela fica disponível. */
const CartaFiancaEmBreve = () => (
    <div className="elev-em-breve elev-em-breve-simples">
        <section className="elev-em-breve-cartao" aria-labelledby="titulo-carta-fianca">
            <span className="elev-em-breve-icone" aria-hidden="true">
                <i className="pi pi-file-check" />
            </span>
            <span className="elev-selo-ouro">Em breve</span>
            <h2 id="titulo-carta-fianca">Carta fiança</h2>
            <p className="elev-muted">A carta-fiança será disponibilizada em até 7 dias para download nesta área assim que emitida pela seguradora.</p>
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
