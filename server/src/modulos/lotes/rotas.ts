import type { FastifyInstance } from "fastify";
import type { Contexto } from "../../contexto";
import { exigir, usuarioDe } from "../auth/guardas";
import { carteiraVigente, criarLote, editarLote, lotesDoAdmin, salvarPercentuais } from "./servico";

export const rotasLotes = (app: FastifyInstance, ctx: Contexto) => {
    const admin = { preHandler: exigir("admin") };

    app.get("/api/carteira", { preHandler: exigir() }, async () => carteiraVigente(ctx));
    app.get<{ Querystring: { ciclo?: string } }>("/api/admin/lotes", admin, async (req) => lotesDoAdmin(ctx, req.query.ciclo));
    app.post("/api/admin/lotes", admin, async (req, res) => res.status(201).send(await criarLote(ctx, usuarioDe(req), req.body)));
    app.patch<{ Params: { id: string } }>("/api/admin/lotes/:id", admin, async (req) => editarLote(ctx, usuarioDe(req), req.params.id, req.body));
    app.post("/api/admin/lotes/percentuais", admin, async (req) => salvarPercentuais(ctx, usuarioDe(req), req.body));
};
