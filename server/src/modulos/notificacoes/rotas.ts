import type { FastifyInstance } from "fastify";
import type { Contexto } from "../../contexto";
import { exigir, usuarioDe } from "../auth/guardas";
import { listarNotificacoes, marcarTodasLidas } from "./servico";

export const rotasNotificacoes = (app: FastifyInstance, ctx: Contexto) => {
    const quem = { preHandler: exigir("usuario", "admin") };
    app.get("/api/notificacoes", quem, async (req) => listarNotificacoes(ctx, usuarioDe(req)));
    app.post("/api/notificacoes/lidas", quem, async (req) => marcarTodasLidas(ctx, usuarioDe(req)));
};
