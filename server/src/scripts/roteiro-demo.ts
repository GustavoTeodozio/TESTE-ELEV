import type { FastifyInstance } from "fastify";
import { ClienteApi, dadosPessoais, documentoTeste, gerarCpf, tokenDoLink } from "./cliente-inject";

export const SENHA_DEMO = "demo12345";

const codigoDoLink = (link: string) => link.split("/convite/")[1]!;

/**
 * Monta a rede de demonstração pelo fluxo normal da aplicação:
 *   admin cria Ana (A) → A convida Bruno (B) → B convida Carla (C)
 *   investidores: Igor (indicado por C), Ivo (por B), Iara (por A)
 *   aporte simulado de R$ 100.000 para cada investidor, com o pagamento confirmado pelo administrador.
 *   lotes da carteira de 12/2026: ouro 30%, veículos 35%, maquinário 15% e imóveis 20%.
 * Todas as contas recebem a senha de demonstração.
 */
export const montarRedeDemo = async (app: FastifyInstance, admin: { email: string; senha: string }) => {
    const anon = new ClienteApi(app);
    const adm = await anon.entrar(admin.email, admin.senha);
    const ativar = async (link: string) => {
        const r = await anon.post("/api/auth/senha", { token: tokenDoLink(link), senha: SENHA_DEMO });
        if (r.status !== 200) throw new Error(`Falha ao definir senha: ${JSON.stringify(r.corpo)}`);
    };
    const exigirOk = (r: { status: number; corpo: any }, passo: string) => {
        if (r.status >= 300) throw new Error(`${passo}: ${r.status} ${JSON.stringify(r.corpo)}`);
        return r.corpo;
    };

    // 1. A: criado manualmente pelo administrador
    const a = exigirOk(
        await adm.formulario("/api/admin/contas", { ...dadosPessoais("Ana Albuquerque", gerarCpf("111444777"), "ana@elev.demo"), perfil: "usuario" }, documentoTeste()),
        "criar A",
    );
    await ativar(a.linkDefinirSenha);

    // perfil único: um link de indicação por conta; "liberar" = o admin libera a comissão de quem vai indicar
    const viaConvite = async (convidador: string, liberar: boolean, nome: string, base9: string, email: string) => {
        const quem = await anon.entrar(convidador, SENHA_DEMO);
        const links = exigirOk(await quem.get("/api/equipe/links"), "links");
        exigirOk(await anon.formulario(`/api/convites/${codigoDoLink(links.link)}/cadastro`, dadosPessoais(nome, gerarCpf(base9), email), documentoTeste()), `cadastro ${nome}`);
        const pendentes = exigirOk(await adm.get("/api/admin/solicitacoes?status=pendente"), "pendentes");
        const sol = pendentes.itens.find((s: any) => s.email === email);
        const aprovacao = exigirOk(await adm.post(`/api/admin/solicitacoes/${sol.id}/aprovar`, {}), `aprovar ${nome}`);
        await ativar(aprovacao.linkDefinirSenha);
        if (liberar) exigirOk(await adm.patch(`/api/admin/contas/${aprovacao.conta.id}`, { comissaoLiberada: true }), `liberar comissão de ${nome}`);
        return aprovacao.conta;
    };

    exigirOk(await adm.patch(`/api/admin/contas/${a.contaId}`, { comissaoLiberada: true }), "liberar comissão de A");
    await viaConvite("ana@elev.demo", true, "Bruno Barreto", "222555888", "bruno@elev.demo");
    await viaConvite("bruno@elev.demo", true, "Carla Campos", "333666999", "carla@elev.demo");
    await viaConvite("carla@elev.demo", false, "Igor Investidor", "444777000", "igor@elev.demo");
    await viaConvite("bruno@elev.demo", false, "Ivo Investidor", "555888111", "ivo@elev.demo");
    await viaConvite("ana@elev.demo", false, "Iara Investidora", "666999222", "iara@elev.demo");

    // lotes da carteira do ciclo 12/2026, abertos pelo administrador
    const lotes: { id: string; tipo: string }[] = [];
    for (const [tipo, descricao] of [
        ["AU", "Ouro físico custodiado."],
        ["AUTO", "Frota de veículos alugados para empresas."],
        ["MOBI", "Máquinas pesadas em contratos de locação."],
        ["IMB", "Imóveis comerciais com aluguel."],
    ] as const) {
        lotes.push(exigirOk(await adm.post("/api/admin/lotes", { tipo, ciclo: "2026-12", descricao }), `lote ${tipo}`));
    }
    const PCT: Record<string, number> = { AU: 3000, AUTO: 3500, MOBI: 1500, IMB: 2000 };
    exigirOk(await adm.post("/api/admin/lotes/percentuais", { ciclo: "2026-12", itens: lotes.map((l) => ({ id: l.id, percentualBps: PCT[l.tipo] })) }), "percentuais dos lotes");

    for (const email of ["igor@elev.demo", "ivo@elev.demo", "iara@elev.demo"]) {
        const inv = await anon.entrar(email, SENHA_DEMO);
        const aporte = exigirOk(await inv.post("/api/aportes", { valorCentavos: 100_000_00, dataAporte: "2026-12-01" }), `aporte ${email}`);
        // o investidor registra; a ELEV confirma que o dinheiro chegou
        exigirOk(await adm.post(`/api/admin/aportes/${aporte.id}/confirmar-pagamento`), `confirmar aporte ${email}`);
    }
};
