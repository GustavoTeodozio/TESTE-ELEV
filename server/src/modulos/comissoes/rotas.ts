import type { FastifyInstance } from "fastify";
import type { Contexto } from "../../contexto";
import { exigir, usuarioDe } from "../auth/guardas";
import { criarAporteSimulado, detalharAporte, listarAportes } from "./servico";

export const rotasAportes = (app: FastifyInstance, ctx: Contexto) => {
    const quem = { preHandler: exigir("usuario", "admin") };
    app.get("/api/aportes", quem, async (req) => ({ itens: await listarAportes(ctx, usuarioDe(req)) }));
    app.post("/api/aportes", quem, async (req, res) => res.status(201).send(await criarAporteSimulado(ctx, usuarioDe(req), req.body)));
    app.get<{ Params: { id: string } }>("/api/aportes/:id", quem, async (req) => detalharAporte(ctx, req.params.id, usuarioDe(req)));
};
