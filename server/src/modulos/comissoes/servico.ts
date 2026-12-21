import { z } from "zod";
import type { Contexto, UsuarioSessao } from "../../contexto";
import type { TabelaAportes, TabelaComissoes } from "../../db/tipos";
import { auditar } from "../../shared/auditoria";
import { erroValidacao, naoEncontrado } from "../../shared/erros";
import { novoId } from "../../shared/ids";
import { agoraIso, dataValida, hojeIso, somarMeses } from "../../shared/tempo";
import { validar } from "../../shared/validacao";
import { pagamentoDoAporte } from "../pagamentos/servico";
import { ascendentes } from "../rede/servico";
import { aplicarBps, APORTE_MINIMO_CENTAVOS, type Beneficiario, calcularComissoes, calcularRendimentoInvestidor, PLANO_VIGENTE } from "./modelo-a";
import { nomeNaRede, nomeNaRedeSql } from "../../shared/nomes";

const MAX_CENTAVOS = 100_000_000_00; // R$ 100 milhões por aporte
/** Aporte de teste do administrador com a própria conta: a partir de R$ 1,00, para testar o pagamento real. */
export const APORTE_MINIMO_ADMIN_CENTAVOS = 1_00;

const EsquemaAporte = z.object({
    investidorId: z.string().optional(),
    /** Administrador investindo com a própria conta: aguarda o pagamento como qualquer investidor. */
    paraMim: z.boolean().optional(),
    valorCentavos: z
        .number({ error: "Informe o valor do aporte." })
        .int("Valor em centavos inteiros.")
        .min(APORTE_MINIMO_ADMIN_CENTAVOS, "O aporte mínimo é de R$ 1,00.")
        .max(MAX_CENTAVOS, "Valor acima do limite por aporte."),
    dataAporte: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, "Use o formato AAAA-MM-DD.")
        .refine(dataValida, "Data inválida.")
        .optional(),
});

/** Captador do investidor + até dois ascendentes dele (as três posições remuneradas do aporte). */
const cadeiaRemunerada = async (ctx: Contexto, captadorId: string): Promise<Beneficiario[]> => {
    const c = await ctx.db.selectFrom("usuarios").select(["id", "nome", "perfil"]).where("id", "=", captadorId).executeTakeFirstOrThrow();
    const captador = { id: c.id, nome: nomeNaRede(c.perfil, c.nome) }; // admin = ELEV
    return [captador, ...(await ascendentes(ctx.db, captadorId, PLANO_VIGENTE.posicoes.length - 1))];
};

/**
 * Registra um aporte SIMULADO e o retrato das comissões que ele geraria.
 * Nenhum valor é cobrado nem pago (modo de simulação).
 * - Conta comum (perfil usuário, toda conta que não é admin): sempre para si mesma.
 * - Administrador: para o investidor escolhido (lançado já confirmado), ou para si mesmo com `paraMim`
 *   (aguarda o pagamento online ou a confirmação manual, como o de qualquer investidor).
 */
export const criarAporteSimulado = async (ctx: Contexto, ator: UsuarioSessao, corpo: unknown) => {
    const pedido = validar(EsquemaAporte, corpo);
    const proprio = ator.perfil === "usuario" || pedido.paraMim === true;
    // só o administrador investindo com a própria conta fica liberado do mínimo do plano (teste de pagamento)
    const testeDoAdmin = ator.perfil === "admin" && pedido.paraMim === true;
    if (!testeDoAdmin && pedido.valorCentavos < APORTE_MINIMO_CENTAVOS) throw erroValidacao({ valorCentavos: "O aporte mínimo é de R$ 1.000,00." });
    const investidorId = proprio ? ator.id : pedido.investidorId;
    if (!investidorId) throw erroValidacao({ investidorId: "Escolha o investidor." });

    const investidor = await ctx.db.selectFrom("usuarios").select(["id", "nome", "perfil", "status", "indicador_id"]).where("id", "=", investidorId).executeTakeFirst();
    // o admin só entra como investidor no próprio aporte; no lançamento, o escolhido precisa ser conta de investidor
    if (!investidor || (investidor.perfil !== "usuario" && !proprio)) throw erroValidacao({ investidorId: "Escolha uma conta de investidor." });
    if (investidor.status !== "ativo") throw erroValidacao({ investidorId: "A conta do investidor não está ativa." });
    // sem captador (investidor direto da ELEV): o aporte vale normalmente, sem nenhuma comissão
    const cadeia = investidor.indicador_id ? await cadeiaRemunerada(ctx, investidor.indicador_id) : [];
    const plano = PLANO_VIGENTE;
    const principal = pedido.valorCentavos;
    const dataAporte = pedido.dataAporte ?? hojeIso();
    const rendimento = calcularRendimentoInvestidor(principal, plano);
    const comissoes = calcularComissoes(principal, cadeia, plano);

    const aporte: TabelaAportes = {
        id: novoId(),
        investidor_id: investidor.id,
        captador_id: investidor.indicador_id,
        plano: plano.codigo,
        principal_centavos: principal,
        data_aporte: dataAporte,
        vencimento: somarMeses(dataAporte, plano.prazoMeses),
        prazo_meses: plano.prazoMeses,
        taxa_investidor_mes_bps: rendimento.taxaMensalBps,
        rendimento_total_centavos: rendimento.rendimentoTotalCentavos,
        criado_por: ator.id,
        criado_em: agoraIso(),
        // quem investe para si aguarda a confirmação do pagamento; o administrador lança para outro já confirmado
        status: proprio ? "aguardando_pagamento" : "ativo",
        pagamento_confirmado_em: proprio ? null : agoraIso(),
        pagamento_confirmado_por: proprio ? null : ator.id,
        contrato_assinado_id: null,
        contrato_assinado_em: null,
    };
    await ctx.db.transaction().execute(async (trx) => {
        await trx.insertInto("aportes_simulados").values(aporte).execute();
        if (comissoes.length) {
            await trx
                .insertInto("comissoes_simuladas")
                .values(
                    comissoes.map((c) => ({
                        id: novoId(),
                        aporte_id: aporte.id,
                        beneficiario_id: c.beneficiario.id,
                        beneficiario_nome: c.beneficiario.nome,
                        posicao: c.posicao,
                        taxa_unica_bps: c.taxaUnicaBps,
                        taxa_mensal_bps: c.taxaMensalBps,
                        meses: c.meses,
                        parcela_inicial_centavos: c.parcelaInicialCentavos,
                        parcela_mensal_centavos: c.parcelaMensalCentavos,
                        total_centavos: c.totalCentavos,
                        percentual_rendimento_bps: c.percentualRendimentoBps,
                    })),
                )
                .execute();
        }
        await auditar(trx, { atorId: ator.id, acao: "aporte.simulado", alvoTipo: "aporte", alvoId: aporte.id, detalhes: { principal, investidorId: investidor.id } });
    });
    return detalharAporte(ctx, aporte.id, ator);
};

const formatarComissao = (c: TabelaComissoes) => ({
    beneficiarioId: c.beneficiario_id,
    beneficiarioNome: c.beneficiario_nome,
    posicao: c.posicao,
    taxaUnicaBps: c.taxa_unica_bps,
    taxaMensalBps: c.taxa_mensal_bps,
    percentualRendimentoBps: c.percentual_rendimento_bps,
    meses: c.meses,
    parcelaInicialCentavos: c.parcela_inicial_centavos,
    parcelaMensalCentavos: c.parcela_mensal_centavos,
    parcelasMensaisCentavos: Array.from({ length: c.meses }, () => c.parcela_mensal_centavos),
    totalCentavos: c.total_centavos,
});

const ORDEM_POSICAO = { captador: 0, ascendente_1: 1, ascendente_2: 2 } as const;

/** Aporte com rendimento do investidor; as comissões da rede só para a administração. */
export const detalharAporte = async (ctx: Contexto, aporteId: string, ator: UsuarioSessao) => {
    const a = await ctx.db
        .selectFrom("aportes_simulados as a")
        .innerJoin("usuarios as inv", "inv.id", "a.investidor_id")
        .leftJoin("usuarios as cap", "cap.id", "a.captador_id")
        .selectAll("a")
        .select(["inv.nome as investidor_nome", nomeNaRedeSql("cap").as("captador_nome")])
        .where("a.id", "=", aporteId)
        .executeTakeFirst();
    if (!a) throw naoEncontrado("Aporte não encontrado.");
    if (ator.perfil === "usuario" && a.investidor_id !== ator.id) throw naoEncontrado("Aporte não encontrado.");

    const rendimentoMensal = aplicarBps(a.principal_centavos, a.taxa_investidor_mes_bps); // taxa gravada no aporte
    const base = {
        id: a.id,
        plano: a.plano,
        investidorId: a.investidor_id,
        investidorNome: a.investidor_nome,
        captadorNome: a.captador_nome, // null: direto ELEV, sem comissões
        principalCentavos: a.principal_centavos,
        dataAporte: a.data_aporte,
        vencimento: a.vencimento,
        prazoMeses: a.prazo_meses,
        taxaInvestidorMesBps: a.taxa_investidor_mes_bps,
        rendimentoMensalCentavos: rendimentoMensal,
        rendimentoTotalCentavos: a.rendimento_total_centavos,
        principalRestituidoCentavos: a.principal_centavos,
        totalNoVencimentoCentavos: a.principal_centavos + a.rendimento_total_centavos,
        criadoEm: a.criado_em,
        status: a.status,
        pagamentoConfirmadoEm: a.pagamento_confirmado_em,
        contratoAssinadoEm: a.contrato_assinado_em,
        // pago online: método, valor pago e o link do comprovante (só o investidor e o admin veem)
        pagamento: await pagamentoDoAporte(ctx.db, a.id),
    };
    if (ator.perfil !== "admin") return base;

    const linhas = (
        await ctx.db
            .selectFrom("comissoes_simuladas as c")
            .leftJoin("usuarios as b", "b.id", "c.beneficiario_id")
            .selectAll("c")
            .select("b.perfil as beneficiario_perfil")
            .where("c.aporte_id", "=", a.id)
            .execute()
    ).map(({ beneficiario_perfil, ...c }) => ({ ...c, beneficiario_nome: nomeNaRede(beneficiario_perfil, c.beneficiario_nome) }));
    const comissoes = linhas.sort((x, y) => ORDEM_POSICAO[x.posicao] - ORDEM_POSICAO[y.posicao]).map(formatarComissao);
    return { ...base, comissoes, totalRedeCentavos: comissoes.reduce((s, c) => s + c.totalCentavos, 0) };
};

/**
 * Investidor: os próprios aportes. Administração: todos, com comissões; com `meus`, só os da própria conta.
 * Os marcados como "não pago" ficam fora; o admin os vê à parte com `naoPagos`.
 */
export const listarAportes = async (ctx: Contexto, ator: UsuarioSessao, meus = false, naoPagos = false) => {
    let q = ctx.db
        .selectFrom("aportes_simulados")
        .select("id")
        .where("status", naoPagos && ator.perfil === "admin" ? "=" : "<>", "nao_pago")
        .orderBy("criado_em", "desc");
    if (ator.perfil === "usuario" || meus) q = q.where("investidor_id", "=", ator.id);
    const ids = await q.execute();
    return Promise.all(ids.map((r) => detalharAporte(ctx, r.id, ator)));
};

/**
 * Minha equipe: as comissões em que a conta é beneficiária (sem dados pessoais do investidor).
 * `liberada` falso: o administrador ainda não liberou a comissão desta conta; os valores aparecem, mas não entram no saque.
 */
export const comissoesDoConsultor = async (ctx: Contexto, consultorId: string) => {
    const conta = await ctx.db.selectFrom("usuarios").select("comissao_liberada").where("id", "=", consultorId).executeTakeFirstOrThrow();
    const linhas = await ctx.db
        .selectFrom("comissoes_simuladas as c")
        .innerJoin("aportes_simulados as a", "a.id", "c.aporte_id")
        .innerJoin("usuarios as cap", "cap.id", "a.captador_id")
        .selectAll("c")
        .select(["a.principal_centavos", "a.data_aporte", "a.vencimento", nomeNaRedeSql("cap").as("captador_nome")])
        .where("c.beneficiario_id", "=", consultorId)
        .where("a.status", "=", "ativo") // comissão só depois do pagamento confirmado
        .orderBy("a.data_aporte", "desc")
        .execute();
    const itens = linhas.map((l) => ({
        aporteId: l.aporte_id,
        dataAporte: l.data_aporte,
        vencimento: l.vencimento,
        principalCentavos: l.principal_centavos,
        captadorNome: l.captador_nome,
        ...formatarComissao(l),
    }));
    return { itens, totalCicloCentavos: itens.reduce((s, i) => s + i.totalCentavos, 0), liberada: conta.comissao_liberada === 1 };
};
