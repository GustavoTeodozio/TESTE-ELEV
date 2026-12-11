import type { FastifyInstance } from "fastify";
import type { Contexto } from "../../contexto";
import { exigir, usuarioDe } from "../auth/guardas";
import { criarAporteSimulado, detalharAporte, listarAportes } from "./servico";

export const rotasAportes = (app: FastifyInstance, ctx: Contexto) => {
    const quem = { preHandler: exigir("usuario", "admin") };
    app.get("/api/aportes", quem, async (req) => {
        const eu = usuarioDe(req);
        const itens = await listarAportes(ctx, eu);
        if (eu.perfil !== "usuario") return { itens };
        // consultor que receberia o próximo aporte (aparece na prévia do contrato); null = aporte direto ELEV
        const consultor = await ctx.db
            .selectFrom("usuarios as u")
            .innerJoin("usuarios as c", "c.id", "u.indicador_id")
            .select("c.nome")
            .where("u.id", "=", eu.id)
            .executeTakeFirst();
        return { itens, consultorNome: consultor?.nome ?? null };
    });
    app.post("/api/aportes", quem, async (req, res) => res.status(201).send(await criarAporteSimulado(ctx, usuarioDe(req), req.body)));
    app.get<{ Params: { id: string } }>("/api/aportes/:id", quem, async (req) => detalharAporte(ctx, req.params.id, usuarioDe(req)));
};
