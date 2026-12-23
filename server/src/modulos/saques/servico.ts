import { PostgresAdapter, sql } from "kysely";
import { z } from "zod";
import type { Contexto, UsuarioSessao } from "../../contexto";
import type { Db } from "../../db/conexao";
import type { StatusSaque, TabelaSaques, TipoSaque } from "../../db/tipos";
import { auditar } from "../../shared/auditoria";
import { conflito, erroValidacao, naoEncontrado, proibido } from "../../shared/erros";
import { novoId } from "../../shared/ids";
import { agoraIso, hojeIso, somarMeses } from "../../shared/tempo";
import { formatarChavePix, mascararChavePix, type TipoChavePix } from "../../shared/pix";
import { validar } from "../../shared/validacao";

/**
 * Regras do saque (decididas em 16/12): mínimo de R$ 100 por pedido, um pedido aberto por vez (pendente ou
 * aprovado), pedido em qualquer dia, pago em até 2 dias úteis, sem taxa por enquanto.
 */
/** Regras do saque (23/12/2026): taxa de R$ 5,00 por saque, descontada do valor; mínimo de R$ 30,00 por pedido. */
export const REGRAS_SAQUE = { prazoDiasUteis: 2, taxaCentavos: 5_00, minimoCentavos: 30_00 } as const;
const ABERTOS: StatusSaque[] = ["pendente", "aprovado"];

type AporteSaldo = { principal_centavos: number; data_aporte: string; vencimento: string; prazo_meses: number; taxa_investidor_mes_bps: number };

/** Meses já creditados: cada aniversário mensal do aporte até hoje, no máximo o prazo do contrato. */
export const mesesCreditados = (a: Pick<AporteSaldo, "data_aporte" | "prazo_meses">, hoje = hojeIso()) => {
    let k = 0;
    while (k < a.prazo_meses && somarMeses(a.data_aporte, k + 1) <= hoje) k++;
    return k;
};
const rendimentoMensal = (a: AporteSaldo) => Math.round((a.principal_centavos * a.taxa_investidor_mes_bps) / 10_000);

/**
 * Quanto o investidor pode sacar: rendimentos já creditados + capital dos contratos vencidos,
 * menos tudo que já pediu (pedidos recusados devolvem o valor ao disponível).
 */
export const saldoDoInvestidor = async (db: Db, usuarioId: string, hoje = hojeIso()) => {
    const aportes = await db
        .selectFrom("aportes_simulados")
        .select(["principal_centavos", "data_aporte", "vencimento", "prazo_meses", "taxa_investidor_mes_bps"])
        .where("investidor_id", "=", usuarioId)
        .where("status", "=", "ativo")
        .execute();
    const rendimentos = aportes.reduce((s, a) => s + mesesCreditados(a, hoje) * rendimentoMensal(a), 0);
    const capitalLiberado = aportes.filter((a) => a.vencimento <= hoje).reduce((s, a) => s + a.principal_centavos, 0);
    const pedidos = await db.selectFrom("saques").select(["valor_centavos", "tipo"]).where("usuario_id", "=", usuarioId).where("status", "!=", "recusado").execute();
    const sacado = pedidos.reduce((s, p) => s + p.valor_centavos, 0);
    const sacadoRendimento = pedidos.filter((p) => p.tipo === "rendimento").reduce((s, p) => s + p.valor_centavos, 0);
    return {
        rendimentosCentavos: rendimentos,
        capitalLiberadoCentavos: capitalLiberado,
        sacadoCentavos: sacado,
        /** rendimento ainda não sacado: decide se o pedido é "rendimento" ou já usa capital ("vencimento") */
        rendimentoLivreCentavos: Math.max(0, rendimentos - sacadoRendimento),
        disponivelCentavos: Math.max(0, rendimentos + capitalLiberado - sacado),
    };
};

/**
 * Comissões já creditadas à conta: a parcela inicial na data do aporte e as mensais a cada aniversário,
 * só de aportes com pagamento confirmado. Conta sem comissão liberada pelo administrador: zero
 * (as comissões ficam guardadas e entram quando ele liberar).
 */
export const comissoesCreditadas = async (db: Db, usuarioId: string, hoje = hojeIso()) => {
    const conta = await db.selectFrom("usuarios").select("comissao_liberada").where("id", "=", usuarioId).executeTakeFirst();
    if (conta?.comissao_liberada !== 1) return 0;
    const linhas = await db
        .selectFrom("comissoes_simuladas as c")
        .innerJoin("aportes_simulados as a", "a.id", "c.aporte_id")
        .select(["a.data_aporte", "a.prazo_meses", "c.parcela_inicial_centavos", "c.parcela_mensal_centavos", "c.meses"])
        .where("c.beneficiario_id", "=", usuarioId)
        .where("a.status", "=", "ativo")
        .execute();
    return linhas.reduce((s, l) => {
        if (l.data_aporte > hoje) return s;
        const meses = mesesCreditados({ data_aporte: l.data_aporte, prazo_meses: Math.min(l.meses, l.prazo_meses) }, hoje);
        return s + l.parcela_inicial_centavos + meses * l.parcela_mensal_centavos;
    }, 0);
};

/**
 * Perfil único: o disponível para saque é rendimentos + capital vencido + comissões liberadas, menos o já pedido.
 * Cada pedido é classificado pela primeira fonte que o cobre: rendimento, depois comissão, depois vencimento (capital).
 */
export const saldoParaSaque = async (db: Db, usuarioId: string, hoje = hojeIso()) => {
    const inv = await saldoDoInvestidor(db, usuarioId, hoje);
    const comissoes = await comissoesCreditadas(db, usuarioId, hoje);
    const sacadoComissao = (await db.selectFrom("saques").select("valor_centavos").where("usuario_id", "=", usuarioId).where("status", "!=", "recusado").where("tipo", "=", "comissao").execute()).reduce(
        (s, p) => s + p.valor_centavos,
        0,
    );
    return {
        ...inv,
        comissoesCentavos: comissoes,
        comissaoLivreCentavos: Math.max(0, comissoes - sacadoComissao),
        disponivelCentavos: Math.max(0, inv.rendimentosCentavos + inv.capitalLiberadoCentavos + comissoes - inv.sacadoCentavos),
    };
};

/** Chave Pix mostrada com o meio escondido: ***.482.117-** ou ma***@email.com. */
export const mascararChave = (tipo: string, chave: string) => mascararChavePix(tipo, chave);

const contaDe = async (db: Db, id: string) => db.selectFrom("usuarios").select(["id", "nome", "perfil", "status", "chave_pix_tipo", "chave_pix"]).where("id", "=", id).executeTakeFirstOrThrow();

/** A chave Pix cadastrada pela pessoa, com o meio escondido; null se ainda não cadastrou. */
export const chaveCadastrada = (u: { chave_pix_tipo: TipoChavePix | null; chave_pix: string | null }) =>
    u.chave_pix_tipo && u.chave_pix ? { tipo: u.chave_pix_tipo, mascara: mascararChavePix(u.chave_pix_tipo, u.chave_pix) } : null;

const paraInvestidor = (s: TabelaSaques) => ({
    id: s.id,
    tipo: s.tipo,
    valorCentavos: s.valor_centavos,
    taxaCentavos: s.taxa_centavos,
    /** o que cai no Pix: valor menos a taxa */
    recebeCentavos: s.valor_centavos - s.taxa_centavos,
    chavePixTipo: s.chave_pix_tipo,
    chavePix: mascararChave(s.chave_pix_tipo, s.chave_pix),
    status: s.status,
    motivoRecusa: s.motivo_recusa,
    criadoEm: s.criado_em,
    pagoEm: s.pago_em,
});

/** Tela "Saque agora": disponível, a chave Pix cadastrada, regras e os pedidos já feitos. */
export const meuSaque = async (ctx: Contexto, eu: UsuarioSessao) => {
    const conta = await contaDe(ctx.db, eu.id);
    const saldo = await saldoParaSaque(ctx.db, eu.id);
    const pedidos = await ctx.db.selectFrom("saques").selectAll().where("usuario_id", "=", eu.id).orderBy("criado_em", "desc").execute();
    return {
        ...saldo,
        ...REGRAS_SAQUE,
        // sem chave cadastrada, a tela pede para cadastrar antes do primeiro saque
        chavePix: chaveCadastrada(conta),
        pedidos: pedidos.map(paraInvestidor),
        // um pedido aberto por vez: enquanto houver um, a tela não deixa pedir outro
        temPedidoAberto: pedidos.some((p) => ABERTOS.includes(p.status)),
    };
};

const EsquemaPedido = z.object({
    valorCentavos: z.number({ error: "Informe o valor do saque." }).int("Valor em centavos inteiros.").min(1, "Informe o valor do saque."),
});

/** Investidor pede um saque: o valor sai do disponível na hora e entra na fila do financeiro. */
export const pedirSaque = async (ctx: Contexto, eu: UsuarioSessao, corpo: unknown) => {
    if (eu.perfil !== "usuario") throw proibido("Só investidores pedem saque.");
    const pedido = validar(EsquemaPedido, corpo);
    const conta = await contaDe(ctx.db, eu.id);

    const novo = await ctx.db.transaction().execute(async (trx) => {
        // conferido dentro da transação: dois pedidos ao mesmo tempo não passam do disponível
        // (no Postgres, trava a conta até o fim; no SQLite as transações já são uma de cada vez)
        if (trx.getExecutor().adapter instanceof PostgresAdapter) await sql`select id from usuarios where id = ${eu.id} for update`.execute(trx);
        const aberto = await trx.selectFrom("saques").select("id").where("usuario_id", "=", eu.id).where("status", "in", ABERTOS).executeTakeFirst();
        if (aberto) throw conflito("saque_em_aberto", "Você já tem um pedido de saque em andamento. Espere ele ser pago para pedir outro.");
        if (pedido.valorCentavos < REGRAS_SAQUE.minimoCentavos) throw erroValidacao({ valorCentavos: "O saque mínimo é de R$ 30,00." });
        const saldo = await saldoParaSaque(trx, eu.id);
        if (pedido.valorCentavos > saldo.disponivelCentavos) {
            throw erroValidacao({ valorCentavos: saldo.disponivelCentavos ? "O valor passa do disponível para saque." : "Você ainda não tem saldo disponível para saque." });
        }
        // o Pix vai para a chave cadastrada pela pessoa (Configurações › Recebimento ou na própria tela do saque)
        if (!conta.chave_pix_tipo || !conta.chave_pix) throw erroValidacao({ chavePix: "Cadastre uma chave Pix para receber o saque." });
        const chave = { tipo: conta.chave_pix_tipo, chave: conta.chave_pix };
        const tipo: TipoSaque =
            pedido.valorCentavos <= saldo.rendimentoLivreCentavos ? "rendimento" : pedido.valorCentavos <= saldo.comissaoLivreCentavos ? "comissao" : "vencimento";
        const saque: TabelaSaques = {
            id: novoId(),
            usuario_id: eu.id,
            tipo,
            valor_centavos: pedido.valorCentavos,
            chave_pix_tipo: chave.tipo,
            chave_pix: chave.chave,
            taxa_centavos: REGRAS_SAQUE.taxaCentavos,
            status: "pendente",
            motivo_recusa: null,
            criado_em: agoraIso(),
            analisado_por: null,
            analisado_em: null,
            pago_em: null,
        };
        await trx.insertInto("saques").values(saque).execute();
        return saque;
    });
    await auditar(ctx.db, { atorId: eu.id, acao: "saque.pedido", alvoTipo: "saque", alvoId: novo.id, detalhes: { valorCentavos: novo.valor_centavos, taxaCentavos: novo.taxa_centavos, tipo: novo.tipo, chavePixTipo: novo.chave_pix_tipo } });
    return paraInvestidor(novo);
};

// ---------- administrador ----------

const mesDe = (iso: string) => iso.slice(0, 7);

/** Comissão que cai no mês corrente: parcela inicial (aporte do mês) ou a parcela mensal dos contratos em curso. */
const comissoesDoMes = async (db: Db, hoje = hojeIso()) => {
    const linhas = await db
        .selectFrom("comissoes_simuladas as c")
        .innerJoin("aportes_simulados as a", "a.id", "c.aporte_id")
        .select(["a.data_aporte", "a.prazo_meses", "c.parcela_inicial_centavos", "c.parcela_mensal_centavos"])
        .where("a.status", "=", "ativo")
        .execute();
    const chave = (iso: string) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1;
    const mes = chave(hoje);
    return linhas.reduce((s, l) => {
        const ini = chave(l.data_aporte);
        return s + (ini === mes ? l.parcela_inicial_centavos : 0) + (mes > ini && mes - ini <= l.prazo_meses ? l.parcela_mensal_centavos : 0);
    }, 0);
};

/** Fila de saques do admin (com a chave completa, para pagar) e os indicadores do topo da tela. */
export const filaDeSaques = async (ctx: Contexto, status: StatusSaque | "todos") => {
    let q = ctx.db
        .selectFrom("saques as s")
        .innerJoin("usuarios as u", "u.id", "s.usuario_id")
        .selectAll("s")
        .select(["u.nome as usuario_nome"])
        .orderBy("s.criado_em", "asc");
    if (status !== "todos") q = q.where("s.status", "=", status);
    const itens = await q.execute();

    const todos = await ctx.db.selectFrom("saques").select(["status", "valor_centavos", "pago_em"]).execute();
    const pendentes = todos.filter((s) => s.status === "pendente");
    const hoje = hojeIso();
    const pagosMes = todos.filter((s) => s.status === "pago" && s.pago_em && mesDe(s.pago_em) === mesDe(hoje));
    const em30 = new Date(Date.parse(`${hoje}T00:00:00Z`) + 30 * 86_400_000).toISOString().slice(0, 10);
    const vencendo = await ctx.db
        .selectFrom("aportes_simulados")
        .select(["principal_centavos"])
        .where("vencimento", ">=", hoje)
        .where("vencimento", "<=", em30)
        .where("status", "=", "ativo")
        .execute();
    const soma = (l: { valor_centavos?: number; principal_centavos?: number }[]) => l.reduce((t, x) => t + (x.valor_centavos ?? x.principal_centavos ?? 0), 0);

    return {
        itens: itens.map((s) => ({
            ...paraInvestidor(s),
            // completa, do jeito que se digita no banco para pagar
            chavePix: formatarChavePix(s.chave_pix_tipo, s.chave_pix),
            usuarioId: s.usuario_id,
            usuarioNome: s.usuario_nome,
            analisadoEm: s.analisado_em,
        })),
        resumo: {
            pendentes: pendentes.length,
            pendentesCentavos: soma(pendentes),
            pagosMes: pagosMes.length,
            pagosMesCentavos: soma(pagosMes),
            vencimentos30Dias: vencendo.length,
            vencimentos30DiasCentavos: soma(vencendo),
            comissoesMesCentavos: await comissoesDoMes(ctx.db, hoje),
        },
    };
};

const PROXIMO: Record<"aprovar" | "pagar" | "recusar", { de: StatusSaque[]; para: StatusSaque }> = {
    aprovar: { de: ["pendente"], para: "aprovado" },
    pagar: { de: ["pendente", "aprovado"], para: "pago" },
    recusar: { de: ["pendente", "aprovado"], para: "recusado" },
};

const EsquemaRecusa = z.object({ motivo: z.string().trim().min(3, "Explique o motivo da recusa.").max(500, "Use até 500 caracteres.") });

/** Admin aprova, marca como pago ("Aprovar e pagar" vai direto) ou recusa (o valor volta ao disponível). */
export const analisarSaque = async (ctx: Contexto, ator: UsuarioSessao, id: string, acao: keyof typeof PROXIMO, corpo: unknown) => {
    const motivo = acao === "recusar" ? validar(EsquemaRecusa, corpo).motivo : null;
    const saque = await ctx.db.selectFrom("saques").selectAll().where("id", "=", id).executeTakeFirst();
    if (!saque) throw naoEncontrado("Pedido de saque não encontrado.");
    const regra = PROXIMO[acao];
    if (!regra.de.includes(saque.status)) throw conflito("saque_status", `Este pedido já está ${saque.status === "pago" ? "pago" : saque.status === "recusado" ? "recusado" : "aprovado"}.`);
    const agora = agoraIso();
    const r = await ctx.db
        .updateTable("saques")
        .set({ status: regra.para, analisado_por: ator.id, analisado_em: agora, ...(acao === "pagar" ? { pago_em: agora } : {}), ...(motivo ? { motivo_recusa: motivo } : {}) })
        .where("id", "=", id)
        .where("status", "in", regra.de) // não sobrescreve quem mudou ao mesmo tempo
        .executeTakeFirst();
    if (!Number(r.numUpdatedRows)) throw conflito("saque_status", "O pedido mudou enquanto você analisava. Atualize a fila.");
    await auditar(ctx.db, { atorId: ator.id, acao: `saque.${acao}`, alvoTipo: "saque", alvoId: id, detalhes: motivo ? { motivo } : undefined });
    return { id, status: regra.para };
};
