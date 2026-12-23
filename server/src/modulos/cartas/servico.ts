import { PostgresAdapter, sql } from "kysely";
import { z } from "zod";
import type { Contexto, UsuarioSessao } from "../../contexto";
import type { StatusCartaFianca, TabelaCartasFianca } from "../../db/tipos";
import { type ArquivoRecebido, detectarTipoDocumento } from "../../shared/arquivo";
import { auditar } from "../../shared/auditoria";
import { conflito, erroValidacao, naoEncontrado } from "../../shared/erros";
import { novoId } from "../../shared/ids";
import { agoraIso } from "../../shared/tempo";
import { validar } from "../../shared/validacao";
import { guardarDocumento, lerArquivoGuardado } from "../documentos/servico";
import { idsDosAdmins, notificar } from "../notificacoes/servico";

/**
 * Carta fiança (23/12/2026): uma por aporte com pagamento confirmado.
 * O investidor pede; o administrador anexa o PDF da seguradora (fica "disponivel" para baixar) ou recusa com motivo.
 * Recusada, a pessoa pode pedir de novo. Pendente ou disponível, não pede outra para o mesmo aporte.
 */
export const PRAZO_CARTA_DIAS = 7;
const ABERTAS: StatusCartaFianca[] = ["pendente", "disponivel"];

const brl = (centavos: number) => (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const paraTela = (c: TabelaCartasFianca) => ({
    id: c.id,
    aporteId: c.aporte_id,
    status: c.status,
    solicitadaEm: c.solicitada_em,
    liberadaEm: c.status === "disponivel" ? c.analisada_em : null,
    motivoRecusa: c.motivo_recusa,
});

/** Aportes confirmados da pessoa, cada um com o pedido de carta mais recente (ou null). */
export const minhasCartas = async (ctx: Contexto, eu: UsuarioSessao) => {
    const aportes = await ctx.db
        .selectFrom("aportes_simulados")
        .select(["id", "principal_centavos", "data_aporte", "vencimento"])
        .where("investidor_id", "=", eu.id)
        .where("status", "=", "ativo")
        .orderBy("data_aporte", "desc")
        .execute();
    const cartas = await ctx.db.selectFrom("cartas_fianca").selectAll().where("usuario_id", "=", eu.id).orderBy("solicitada_em", "desc").execute();
    return {
        prazoDias: PRAZO_CARTA_DIAS,
        itens: aportes.map((a) => {
            const carta = cartas.find((c) => c.aporte_id === a.id);
            return { aporteId: a.id, valorCentavos: a.principal_centavos, dataAporte: a.data_aporte, vencimento: a.vencimento, carta: carta ? paraTela(carta) : null };
        }),
    };
};

const EsquemaPedido = z.object({ aporteId: z.string().trim().min(1, "Escolha o aporte.") });

/** Investidor pede a carta fiança de um aporte seu com pagamento confirmado. */
export const pedirCarta = async (ctx: Contexto, eu: UsuarioSessao, corpo: unknown) => {
    const { aporteId } = validar(EsquemaPedido, corpo);
    const nova = await ctx.db.transaction().execute(async (trx) => {
        // dois pedidos ao mesmo tempo para o mesmo aporte: no Postgres, trava o aporte até o fim
        if (trx.getExecutor().adapter instanceof PostgresAdapter) await sql`select id from aportes_simulados where id = ${aporteId} for update`.execute(trx);
        const a = await trx.selectFrom("aportes_simulados").select(["id", "status", "investidor_id", "principal_centavos"]).where("id", "=", aporteId).executeTakeFirst();
        if (!a || a.investidor_id !== eu.id) throw naoEncontrado("Aporte não encontrado.");
        if (a.status !== "ativo") throw conflito("aporte_nao_confirmado", "A carta fiança só pode ser pedida depois que o pagamento do aporte for confirmado.");
        const aberta = await trx.selectFrom("cartas_fianca").select("status").where("aporte_id", "=", a.id).where("status", "in", ABERTAS).executeTakeFirst();
        if (aberta) throw conflito("carta_ja_pedida", aberta.status === "pendente" ? "A carta fiança deste aporte já foi pedida." : "A carta fiança deste aporte já está disponível.");
        const carta: TabelaCartasFianca = {
            id: novoId(),
            aporte_id: a.id,
            usuario_id: eu.id,
            status: "pendente",
            solicitada_em: agoraIso(),
            documento_id: null,
            motivo_recusa: null,
            analisada_por: null,
            analisada_em: null,
        };
        await trx.insertInto("cartas_fianca").values(carta).execute();
        await notificar(trx, await idsDosAdmins(trx), {
            tipo: "carta_pedida",
            titulo: "Carta fiança pedida",
            texto: `${eu.nome} pediu a carta fiança do aporte de ${brl(a.principal_centavos)}.`,
            link: "/admin/cartas-fianca",
        });
        await auditar(trx, { atorId: eu.id, acao: "carta.pedida", alvoTipo: "carta_fianca", alvoId: carta.id, detalhes: { aporteId: a.id } });
        return carta;
    });
    return paraTela(nova);
};

/** PDF da carta: o próprio investidor ou o administrador baixam; cada acesso fica auditado. */
export const baixarCarta = async (ctx: Contexto, ator: UsuarioSessao, id: string) => {
    const c = await ctx.db.selectFrom("cartas_fianca").selectAll().where("id", "=", id).executeTakeFirst();
    if (!c || (ator.perfil !== "admin" && c.usuario_id !== ator.id)) throw naoEncontrado("Carta fiança não encontrada.");
    if (c.status !== "disponivel" || !c.documento_id) throw naoEncontrado("A carta fiança ainda não está disponível.");
    const doc = await ctx.db.selectFrom("documentos").selectAll().where("id", "=", c.documento_id).executeTakeFirstOrThrow();
    const conteudo = await lerArquivoGuardado(ctx, doc.chave_armazenamento);
    await auditar(ctx.db, { atorId: ator.id, acao: "carta.baixada", alvoTipo: "carta_fianca", alvoId: c.id });
    return { nome: `carta-fianca-elev-${c.aporte_id.slice(0, 8)}.pdf`, conteudo };
};

// ---------- administrador ----------

export type FiltroCartas = StatusCartaFianca | "todas";

/** Pedidos de carta fiança, com o nome da pessoa e o aporte; e quantos estão pendentes. */
export const filaDeCartas = async (ctx: Contexto, status: FiltroCartas) => {
    let q = ctx.db
        .selectFrom("cartas_fianca as c")
        .innerJoin("usuarios as u", "u.id", "c.usuario_id")
        .innerJoin("aportes_simulados as a", "a.id", "c.aporte_id")
        .selectAll("c")
        .select(["u.nome as usuario_nome", "u.email as usuario_email", "a.principal_centavos", "a.data_aporte"])
        .orderBy("c.solicitada_em", "asc");
    if (status !== "todas") q = q.where("c.status", "=", status);
    const linhas = await q.execute();
    const pendentes = await ctx.db
        .selectFrom("cartas_fianca")
        .select((eb) => eb.fn.countAll<number>().as("n"))
        .where("status", "=", "pendente")
        .executeTakeFirstOrThrow();
    return {
        prazoDias: PRAZO_CARTA_DIAS,
        pendentes: Number(pendentes.n),
        itens: linhas.map((l) => ({
            ...paraTela(l),
            usuarioId: l.usuario_id,
            usuarioNome: l.usuario_nome,
            usuarioEmail: l.usuario_email,
            valorCentavos: l.principal_centavos,
            dataAporte: l.data_aporte,
            analisadaEm: l.analisada_em,
        })),
    };
};

/** Admin anexa o PDF da seguradora: a carta fica disponível para a pessoa baixar. Anexar de novo troca o arquivo. */
export const anexarCarta = async (ctx: Contexto, ator: UsuarioSessao, id: string, arquivo: ArquivoRecebido | null) => {
    const c = await ctx.db.selectFrom("cartas_fianca").selectAll().where("id", "=", id).executeTakeFirst();
    if (!c) throw naoEncontrado("Pedido de carta fiança não encontrado.");
    if (c.status === "recusada") throw conflito("carta_status", "Este pedido foi recusado. A pessoa pode pedir de novo.");
    if (!arquivo || arquivo.conteudo.length === 0) throw erroValidacao({ documento: "Envie o PDF da carta fiança." });
    const tipo = detectarTipoDocumento(arquivo.conteudo);
    if (tipo?.mime !== "application/pdf") throw erroValidacao({ documento: "Envie a carta fiança em PDF." });
    const guardado = await guardarDocumento(ctx, { ...arquivo, ...tipo });
    const agora = agoraIso();
    try {
        await ctx.db.transaction().execute(async (trx) => {
            await trx.insertInto("documentos").values(guardado.registro).execute();
            const r = await trx
                .updateTable("cartas_fianca")
                .set({ status: "disponivel", documento_id: guardado.id, analisada_por: ator.id, analisada_em: agora })
                .where("id", "=", c.id)
                .where("status", "in", ABERTAS)
                .executeTakeFirst();
            if (!Number(r.numUpdatedRows)) throw conflito("carta_status", "O pedido mudou enquanto você analisava. Atualize a lista.");
            await auditar(trx, { atorId: ator.id, acao: "carta.liberada", alvoTipo: "carta_fianca", alvoId: c.id, detalhes: { documentoId: guardado.id, substituiu: c.documento_id } });
            if (c.status === "pendente") {
                await notificar(trx, [c.usuario_id], {
                    tipo: "carta_disponivel",
                    titulo: "Carta fiança disponível",
                    texto: "Sua carta fiança foi emitida e já está disponível para download.",
                    link: "/carta-fianca",
                });
            }
        });
    } catch (e) {
        await guardado.desfazer();
        throw e;
    }
    return { id: c.id, status: "disponivel" as const };
};

const EsquemaRecusa = z.object({ motivo: z.string().trim().min(3, "Explique o motivo da recusa.").max(500, "Use até 500 caracteres.") });

/** Admin recusa um pedido pendente, com motivo (a pessoa vê o motivo e pode pedir de novo). */
export const recusarCarta = async (ctx: Contexto, ator: UsuarioSessao, id: string, corpo: unknown) => {
    const { motivo } = validar(EsquemaRecusa, corpo);
    const c = await ctx.db.selectFrom("cartas_fianca").select(["id", "status", "usuario_id"]).where("id", "=", id).executeTakeFirst();
    if (!c) throw naoEncontrado("Pedido de carta fiança não encontrado.");
    if (c.status !== "pendente") throw conflito("carta_status", c.status === "disponivel" ? "Esta carta já foi liberada." : "Este pedido já foi recusado.");
    await ctx.db.transaction().execute(async (trx) => {
        const r = await trx
            .updateTable("cartas_fianca")
            .set({ status: "recusada", motivo_recusa: motivo, analisada_por: ator.id, analisada_em: agoraIso() })
            .where("id", "=", id)
            .where("status", "=", "pendente")
            .executeTakeFirst();
        if (!Number(r.numUpdatedRows)) throw conflito("carta_status", "O pedido mudou enquanto você analisava. Atualize a lista.");
        await auditar(trx, { atorId: ator.id, acao: "carta.recusada", alvoTipo: "carta_fianca", alvoId: id, detalhes: { motivo } });
        await notificar(trx, [c.usuario_id], { tipo: "carta_recusada", titulo: "Carta fiança recusada", texto: `Motivo: ${motivo}`, link: "/carta-fianca" });
    });
    return { id, status: "recusada" as const };
};
