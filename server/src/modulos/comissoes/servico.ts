import { z } from "zod";
import type { Contexto, UsuarioSessao } from "../../contexto";
import type { TabelaAportes, TabelaComissoes } from "../../db/tipos";
import { auditar } from "../../shared/auditoria";
import { erroValidacao, naoEncontrado, proibido } from "../../shared/erros";
import { novoId } from "../../shared/ids";
import { agoraIso, dataValida, hojeIso, somarMeses } from "../../shared/tempo";
import { validar } from "../../shared/validacao";
import { ascendentes } from "../rede/servico";
import { type Beneficiario, calcularComissoes, calcularRendimentoInvestidor, MODELO_A_REVISADO } from "./modelo-a";

const MAX_CENTAVOS = 100_000_000_00; // R$ 100 milhões por aporte simulado

const EsquemaAporte = z.object({
    investidorId: z.string().optional(),
    valorCentavos: z
        .number({ error: "Informe o valor do aporte." })
        .int("Valor em centavos inteiros.")
        .positive("Informe um valor maior que zero.")
        .max(MAX_CENTAVOS, "Valor acima do limite da simulação."),
    dataAporte: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, "Use o formato AAAA-MM-DD.")
        .refine(dataValida, "Data inválida.")
        .optional(),
});

/** Captador do investidor + até dois ascendentes dele (as três posições remuneradas do aporte). */
const cadeiaRemunerada = async (ctx: Contexto, captadorId: string): Promise<Beneficiario[]> => {
    const captador = await ctx.db.selectFrom("usuarios").select(["id", "nome"]).where("id", "=", captadorId).executeTakeFirstOrThrow();
    return [captador, ...(await ascendentes(ctx.db, captadorId, MODELO_A_REVISADO.posicoes.length - 1))];
};

/**
 * Registra um aporte SIMULADO e o retrato das comissões que ele geraria.
 * Nenhum valor é cobrado nem pago (modo de simulação).
 * - Investidor (perfil usuário): sempre para si mesmo.
 * - Administrador: para o investidor escolhido.
 */
export const criarAporteSimulado = async (ctx: Contexto, ator: UsuarioSessao, corpo: unknown) => {
    const pedido = validar(EsquemaAporte, corpo);
    if (ator.perfil === "consultor") throw proibido("Consultores não registram aportes. Use o link de indicação de investidor.");
    const investidorId = ator.perfil === "usuario" ? ator.id : pedido.investidorId;
    if (!investidorId) throw erroValidacao({ investidorId: "Escolha o investidor." });

    const investidor = await ctx.db.selectFrom("usuarios").select(["id", "nome", "perfil", "status", "indicador_id"]).where("id", "=", investidorId).executeTakeFirst();
    if (!investidor || investidor.perfil !== "usuario") throw erroValidacao({ investidorId: "Escolha uma conta de investidor." });
    if (investidor.status !== "ativo") throw erroValidacao({ investidorId: "A conta do investidor não está ativa." });
    if (!investidor.indicador_id) {
        throw erroValidacao({ investidorId: "Este investidor não tem consultor captador vinculado. Informe o captador na conta antes de simular." });
    }

    const cadeia = await cadeiaRemunerada(ctx, investidor.indicador_id);
    const principal = pedido.valorCentavos;
    const dataAporte = pedido.dataAporte ?? hojeIso();
    const rendimento = calcularRendimentoInvestidor(principal);
    const comissoes = calcularComissoes(principal, cadeia);

    const aporte: TabelaAportes = {
        id: novoId(),
        investidor_id: investidor.id,
        captador_id: investidor.indicador_id,
        plano: MODELO_A_REVISADO.codigo,
        principal_centavos: principal,
        data_aporte: dataAporte,
        vencimento: somarMeses(dataAporte, MODELO_A_REVISADO.prazoMeses),
        prazo_meses: MODELO_A_REVISADO.prazoMeses,
        taxa_investidor_mes_bps: rendimento.taxaMensalBps,
        rendimento_total_centavos: rendimento.rendimentoTotalCentavos,
        criado_por: ator.id,
        criado_em: agoraIso(),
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
        .innerJoin("usuarios as cap", "cap.id", "a.captador_id")
        .selectAll("a")
        .select(["inv.nome as investidor_nome", "cap.nome as captador_nome"])
        .where("a.id", "=", aporteId)
        .executeTakeFirst();
    if (!a) throw naoEncontrado("Aporte não encontrado.");
    if (ator.perfil === "usuario" && a.investidor_id !== ator.id) throw naoEncontrado("Aporte não encontrado.");
    if (ator.perfil === "consultor") throw proibido();

    const rendimento = calcularRendimentoInvestidor(a.principal_centavos);
    const base = {
        id: a.id,
        plano: a.plano,
        investidorId: a.investidor_id,
        investidorNome: a.investidor_nome,
        captadorNome: a.captador_nome,
        principalCentavos: a.principal_centavos,
        dataAporte: a.data_aporte,
        vencimento: a.vencimento,
        prazoMeses: a.prazo_meses,
        taxaInvestidorMesBps: a.taxa_investidor_mes_bps,
        rendimentoMensalCentavos: rendimento.rendimentoMensalCentavos,
        rendimentoTotalCentavos: a.rendimento_total_centavos,
        principalRestituidoCentavos: a.principal_centavos,
        totalNoVencimentoCentavos: a.principal_centavos + a.rendimento_total_centavos,
        criadoEm: a.criado_em,
    };
    if (ator.perfil !== "admin") return base;

    const linhas = await ctx.db.selectFrom("comissoes_simuladas").selectAll().where("aporte_id", "=", a.id).execute();
    const comissoes = linhas.sort((x, y) => ORDEM_POSICAO[x.posicao] - ORDEM_POSICAO[y.posicao]).map(formatarComissao);
    return { ...base, comissoes, totalRedeCentavos: comissoes.reduce((s, c) => s + c.totalCentavos, 0) };
};

/** Investidor: os próprios aportes. Administração: todos, com comissões. */
export const listarAportes = async (ctx: Contexto, ator: UsuarioSessao) => {
    if (ator.perfil === "consultor") throw proibido();
    let q = ctx.db.selectFrom("aportes_simulados").select("id").orderBy("criado_em", "desc");
    if (ator.perfil === "usuario") q = q.where("investidor_id", "=", ator.id);
    const ids = await q.execute();
    return Promise.all(ids.map((r) => detalharAporte(ctx, r.id, ator)));
};

/** Consultor: as comissões simuladas em que ele é beneficiário (sem dados pessoais do investidor). */
export const comissoesDoConsultor = async (ctx: Contexto, consultorId: string) => {
    const linhas = await ctx.db
        .selectFrom("comissoes_simuladas as c")
        .innerJoin("aportes_simulados as a", "a.id", "c.aporte_id")
        .innerJoin("usuarios as cap", "cap.id", "a.captador_id")
        .selectAll("c")
        .select(["a.principal_centavos", "a.data_aporte", "a.vencimento", "cap.nome as captador_nome"])
        .where("c.beneficiario_id", "=", consultorId)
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
    return { itens, totalCicloCentavos: itens.reduce((s, i) => s + i.totalCentavos, 0) };
};
