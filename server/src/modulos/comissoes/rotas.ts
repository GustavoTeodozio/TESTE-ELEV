import type { FastifyInstance } from "fastify";
import type { Contexto } from "../../contexto";
import type { FastifyReply } from "fastify";
import { lerFormulario } from "../../shared/multipart";
import { exigir, usuarioDe } from "../auth/guardas";
import { anexarContratoAssinado, confirmarPagamento, contratoAssinado, contratoPdf, desfazerNaoPago, marcarNaoPago } from "./contrato";
import { criarAporteSimulado, detalharAporte, listarAportes } from "./servico";
import { nomeNaRede } from "../../shared/nomes";

export const rotasAportes = (app: FastifyInstance, ctx: Contexto) => {
    const quem = { preHandler: exigir("usuario", "admin") };
    // ?meus=1: o admin pede só os aportes da própria conta (a área do investidor dele)
    // ?naoPagos=1: o admin pede só os marcados como "não pago"
    app.get<{ Querystring: { meus?: string; naoPagos?: string } }>("/api/aportes", quem, async (req) => {
        const eu = usuarioDe(req);
        const meus = req.query.meus === "1";
        const itens = await listarAportes(ctx, eu, meus, req.query.naoPagos === "1");
        const pagamentoOnline = !!ctx.pagamentos; // o botão "Pagar com Pix ou cartão" só aparece com o pagamento online ligado
        if (eu.perfil !== "usuario" && !meus) return { itens, pagamentoOnline };
        // consultor que receberia o próximo aporte (aparece na prévia do contrato); null = aporte direto ELEV
        const consultor = await ctx.db
            .selectFrom("usuarios as u")
            .innerJoin("usuarios as c", "c.id", "u.indicador_id")
            .select(["c.nome", "c.perfil"])
            .where("u.id", "=", eu.id)
            .executeTakeFirst();
        return { itens, consultorNome: consultor ? nomeNaRede(consultor.perfil, consultor.nome) : null, pagamentoOnline };
    });
    app.post("/api/aportes", quem, async (req, res) => res.status(201).send(await criarAporteSimulado(ctx, usuarioDe(req), req.body)));
    app.get<{ Params: { id: string } }>("/api/aportes/:id", quem, async (req) => detalharAporte(ctx, req.params.id, usuarioDe(req)));

    // contrato: PDF gerado pelo sistema e o assinado (anexado pelo administrador)
    const enviarPdf = (res: FastifyReply, arquivo: { nome: string; conteudo: Buffer }) =>
        res
            .header("Content-Type", "application/pdf")
            .header("Content-Disposition", `attachment; filename="${arquivo.nome}"`)
            .header("Cache-Control", "no-store, private")
            .header("X-Content-Type-Options", "nosniff")
            .send(arquivo.conteudo);
    app.get<{ Params: { id: string } }>("/api/aportes/:id/contrato", quem, async (req, res) => enviarPdf(res, await contratoPdf(ctx, usuarioDe(req), req.params.id)));
    app.get<{ Params: { id: string } }>("/api/aportes/:id/contrato-assinado", quem, async (req, res) => enviarPdf(res, await contratoAssinado(ctx, usuarioDe(req), req.params.id)));

    const admin = { preHandler: exigir("admin") };
    app.post<{ Params: { id: string } }>("/api/admin/aportes/:id/confirmar-pagamento", admin, async (req) => confirmarPagamento(ctx, usuarioDe(req), req.params.id));
    app.post<{ Params: { id: string } }>("/api/admin/aportes/:id/nao-pago", admin, async (req) => marcarNaoPago(ctx, usuarioDe(req), req.params.id));
    app.post<{ Params: { id: string } }>("/api/admin/aportes/:id/desfazer-nao-pago", admin, async (req) => desfazerNaoPago(ctx, usuarioDe(req), req.params.id));
    app.post<{ Params: { id: string } }>("/api/admin/aportes/:id/contrato-assinado", admin, async (req) => {
        const { arquivo } = await lerFormulario(req);
        return anexarContratoAssinado(ctx, usuarioDe(req), req.params.id, arquivo);
    });
};
