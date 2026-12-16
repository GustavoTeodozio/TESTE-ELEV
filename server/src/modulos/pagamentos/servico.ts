import type { Kysely } from "kysely";
import { z } from "zod";
import type { Contexto, UsuarioSessao } from "../../contexto";
import type { BancoDeDados, TabelaPagamentos } from "../../db/tipos";
import { auditar } from "../../shared/auditoria";
import { conflito, ErroApp, naoEncontrado } from "../../shared/erros";
import { novoId } from "../../shared/ids";
import { agoraIso } from "../../shared/tempo";
import { idsDosAdmins, notificar } from "../notificacoes/servico";
import type { GatewayPagamento, MetodoPagamento } from "./infinitepay";

/**
 * Pagamento do aporte. Dois caminhos ativam um aporte "aguardando_pagamento":
 * - o administrador clica em "Confirmar pagamento" (TED, depósito ou qualquer pagamento por fora);
 * - a InfinitePay avisa (webhook) ou a pessoa volta do checkout, e o servidor CONFERE o pagamento na InfinitePay.
 * Nenhum aviso vale sem a conferência: o webhook não tem assinatura.
 */

const brl = (centavos: number) => (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const NOME_METODO: Record<MetodoPagamento, string> = { pix: "Pix", credit_card: "cartão" };

type DadosPagamento = { pagamentoId: string; transacaoNsu: string; metodo: MetodoPagamento | null; valorPagoCentavos: number | null; comprovanteUrl: string | null };

/**
 * Passa o aporte para "ativo" (rende, entra no saldo e gera comissão) e avisa no sino.
 * Devolve false se ele já estava ativo: chamar duas vezes não faz nada na segunda.
 */
export const ativarAporte = async (db: Kysely<BancoDeDados>, aporteId: string, origem: { porId: string } | { pagamento: DadosPagamento }) => {
    const agora = agoraIso();
    return db.transaction().execute(async (trx) => {
        const r = await trx
            .updateTable("aportes_simulados")
            .set({ status: "ativo", pagamento_confirmado_em: agora, pagamento_confirmado_por: "porId" in origem ? origem.porId : null })
            .where("id", "=", aporteId)
            .where("status", "=", "aguardando_pagamento")
            .executeTakeFirst();
        if (!Number(r.numUpdatedRows)) return false;
        const a = await trx
            .selectFrom("aportes_simulados as a")
            .innerJoin("usuarios as u", "u.id", "a.investidor_id")
            .select(["a.investidor_id", "a.principal_centavos", "u.nome"])
            .where("a.id", "=", aporteId)
            .executeTakeFirstOrThrow();

        if ("pagamento" in origem) {
            const p = origem.pagamento;
            await trx
                .updateTable("pagamentos")
                .set({ status: "pago", transacao_nsu: p.transacaoNsu, metodo: p.metodo, valor_pago_centavos: p.valorPagoCentavos, comprovante_url: p.comprovanteUrl, pago_em: agora })
                .where("id", "=", p.pagamentoId)
                .execute();
            await auditar(trx, { atorId: null, acao: "aporte.pagamento_confirmado", alvoTipo: "aporte", alvoId: aporteId, detalhes: { via: "infinitepay", metodo: p.metodo, transacaoNsu: p.transacaoNsu } });
            const via = p.metodo ? ` via ${NOME_METODO[p.metodo]}` : "";
            await notificar(trx, await idsDosAdmins(trx), { tipo: "aporte_pago", titulo: "Aporte pago", texto: `${a.nome} pagou ${brl(a.principal_centavos)}${via}.`, link: "/admin/comissoes" });
        } else {
            await auditar(trx, { atorId: origem.porId, acao: "aporte.pagamento_confirmado", alvoTipo: "aporte", alvoId: aporteId });
        }
        await notificar(trx, [a.investidor_id], {
            tipo: "pagamento_confirmado",
            titulo: "Pagamento confirmado",
            texto: `Seu aporte de ${brl(a.principal_centavos)} está ativo e já começa a render.`,
            link: "/investimentos",
        });
        return true;
    });
};

const gateway = (ctx: Contexto): GatewayPagamento => {
    if (!ctx.pagamentos) throw new ErroApp(409, "pagamento_indisponivel", "O pagamento online não está disponível. Fale com a ELEV para pagar o aporte.");
    return ctx.pagamentos;
};

/** Endereço público da API para o webhook (a InfinitePay só chama HTTPS público). */
const urlWebhook = (ctx: Contexto) => `${(ctx.config.API_PUBLICA_URL ?? ctx.config.APP_URL).replace(/\/$/, "")}/api/pagamentos/infinitepay/webhook`;

/**
 * Link de pagamento do aporte da própria pessoa. Reaproveita o link aberto que ainda vale por mais de 10 minutos;
 * senão cria outro (um link da InfinitePay não pode ser cancelado nem prorrogado).
 */
export const linkDePagamento = async (ctx: Contexto, eu: UsuarioSessao, aporteId: string) => {
    const g = gateway(ctx);
    const a = await ctx.db
        .selectFrom("aportes_simulados as a")
        .innerJoin("usuarios as u", "u.id", "a.investidor_id")
        .select(["a.id", "a.investidor_id", "a.status", "a.principal_centavos", "a.prazo_meses", "u.nome", "u.email", "u.celular"])
        .where("a.id", "=", aporteId)
        .executeTakeFirst();
    if (!a || a.investidor_id !== eu.id) throw naoEncontrado("Aporte não encontrado.");
    if (a.status !== "aguardando_pagamento") throw conflito("pagamento_ja_confirmado", "O pagamento deste aporte já foi confirmado.");

    const folga = new Date(Date.now() + 10 * 60_000).toISOString();
    const aberto = await ctx.db
        .selectFrom("pagamentos")
        .select(["url", "valido_ate"])
        .where("aporte_id", "=", a.id)
        .where("status", "=", "aberto")
        .where("valor_centavos", "=", a.principal_centavos)
        .where("valido_ate", ">", folga)
        .orderBy("criado_em", "desc")
        .executeTakeFirst();
    if (aberto) return { url: aberto.url, validoAte: aberto.valido_ate };

    const validoAte = new Date(Date.now() + ctx.config.PAGAMENTO_LINK_HORAS * 3_600_000).toISOString();
    const retorno = `${ctx.config.APP_URL.replace(/\/$/, "")}/investimentos?pagamento=${encodeURIComponent(a.id)}`;
    const link = await g
        .criarLink({
            pedidoId: a.id,
            descricao: `Aporte ELEV — ${a.prazo_meses} meses`,
            valorCentavos: a.principal_centavos,
            cliente: { nome: a.nome, email: a.email, telefone: a.celular },
            retornoUrl: retorno,
            webhookUrl: urlWebhook(ctx),
            validoAte,
        })
        .catch(() => {
            throw new ErroApp(502, "pagamento_falhou", "Não conseguimos abrir o pagamento agora. Tente de novo em alguns minutos.");
        });
    const registro: TabelaPagamentos = {
        id: novoId(),
        aporte_id: a.id,
        provedor: "infinitepay",
        slug: link.slug,
        url: link.url,
        valor_centavos: a.principal_centavos,
        valido_ate: validoAte,
        status: "aberto",
        transacao_nsu: null,
        metodo: null,
        valor_pago_centavos: null,
        comprovante_url: null,
        pago_em: null,
        criado_em: agoraIso(),
    };
    await ctx.db.insertInto("pagamentos").values(registro).execute();
    await auditar(ctx.db, { atorId: eu.id, acao: "pagamento.link_criado", alvoTipo: "aporte", alvoId: a.id, detalhes: { slug: link.slug, validoAte } });
    return { url: link.url, validoAte };
};

/** O que chega da InfinitePay, pelo webhook ou pelos parâmetros do endereço de retorno. */
const EsquemaAviso = z.object({
    order_nsu: z.string().min(1).max(100),
    transaction_nsu: z.string().min(1).max(200),
    slug: z.string().min(1).max(200),
    receipt_url: z.string().max(1000).optional().nullable(),
});

/** Só aceita comprovante da própria InfinitePay (o link é mostrado ao investidor e ao admin). */
const comprovanteSeguro = (url: string | null | undefined) => {
    if (!url) return null;
    try {
        const u = new URL(url);
        return u.protocol === "https:" && (u.hostname === "infinitepay.io" || u.hostname.endsWith(".infinitepay.io")) ? u.toString() : null;
    } catch {
        return null;
    }
};

export type ResultadoConferencia = "confirmado" | "ja_confirmado" | "nao_pago" | "ignorado";

/**
 * Confere um aviso na InfinitePay e, se o pagamento é verdadeiro e do valor do aporte, ativa o aporte.
 * Idempotente: o mesmo aviso repetido não faz nada a mais.
 */
export const conferirAviso = async (ctx: Contexto, dados: unknown): Promise<ResultadoConferencia> => {
    const g = gateway(ctx);
    const r = EsquemaAviso.safeParse(dados);
    if (!r.success) return "ignorado";
    const aviso = r.data;
    // o link precisa ser um dos nossos e deste aporte
    const pag = await ctx.db.selectFrom("pagamentos").selectAll().where("slug", "=", aviso.slug).where("aporte_id", "=", aviso.order_nsu).executeTakeFirst();
    if (!pag) return "ignorado";
    if (pag.status === "pago") return "ja_confirmado";

    const c = await g.conferir({ pedidoId: aviso.order_nsu, transacaoNsu: aviso.transaction_nsu, slug: aviso.slug });
    if (!c.pago) return "nao_pago";
    // conta o valor cobrado (amount), não o pago: o parcelamento com juros fica por conta da pessoa
    if (c.valorCentavos !== null && c.valorCentavos < pag.valor_centavos) {
        await auditar(ctx.db, { atorId: null, acao: "pagamento.valor_divergente", alvoTipo: "aporte", alvoId: pag.aporte_id, detalhes: { esperado: pag.valor_centavos, recebido: c.valorCentavos } });
        return "nao_pago";
    }
    const ativou = await ativarAporte(ctx.db, pag.aporte_id, {
        pagamento: {
            pagamentoId: pag.id,
            transacaoNsu: aviso.transaction_nsu,
            metodo: c.metodo,
            valorPagoCentavos: c.valorPagoCentavos ?? c.valorCentavos,
            comprovanteUrl: comprovanteSeguro(aviso.receipt_url),
        },
    });
    if (!ativou) {
        // o admin já tinha confirmado à mão: guarda o comprovante mesmo assim
        await ctx.db
            .updateTable("pagamentos")
            .set({ status: "pago", transacao_nsu: aviso.transaction_nsu, metodo: c.metodo, valor_pago_centavos: c.valorPagoCentavos ?? c.valorCentavos, comprovante_url: comprovanteSeguro(aviso.receipt_url), pago_em: agoraIso() })
            .where("id", "=", pag.id)
            .execute();
        return "ja_confirmado";
    }
    return "confirmado";
};

/** A pessoa voltou do checkout: confere o pagamento do próprio aporte na hora (sem esperar o webhook). */
export const conferirRetorno = async (ctx: Contexto, eu: UsuarioSessao, aporteId: string, corpo: unknown) => {
    const a = await ctx.db.selectFrom("aportes_simulados").select(["investidor_id", "status"]).where("id", "=", aporteId).executeTakeFirst();
    if (!a || a.investidor_id !== eu.id) throw naoEncontrado("Aporte não encontrado.");
    if (a.status === "ativo") return { situacao: "ja_confirmado" as const };
    const c = (corpo ?? {}) as Record<string, unknown>;
    const situacao = await conferirAviso(ctx, { order_nsu: aporteId, transaction_nsu: c.transactionNsu, slug: c.slug, receipt_url: c.receiptUrl }).catch(() => "nao_pago" as const);
    return { situacao };
};

/** Pagamento pago do aporte (para "Ver comprovante"); null se não foi pago pela InfinitePay. */
export const pagamentoDoAporte = async (db: Kysely<BancoDeDados>, aporteId: string) => {
    const p = await db
        .selectFrom("pagamentos")
        .select(["metodo", "valor_pago_centavos", "comprovante_url", "pago_em"])
        .where("aporte_id", "=", aporteId)
        .where("status", "=", "pago")
        .orderBy("pago_em", "desc")
        .executeTakeFirst();
    return p ? { metodo: p.metodo, valorPagoCentavos: p.valor_pago_centavos, comprovanteUrl: p.comprovante_url, pagoEm: p.pago_em } : null;
};
