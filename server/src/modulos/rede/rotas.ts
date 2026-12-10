import type { FastifyInstance } from "fastify";
import type { Contexto } from "../../contexto";
import { exigir, usuarioDe } from "../auth/guardas";
import { comissoesDoConsultor } from "../comissoes/servico";
import { z } from "zod";
import { validar } from "../../shared/validacao";
import { linksDoConsultor, renovarConvite } from "../convites/servico";
import { redeCompleta, redeDe } from "./servico";

/** Minha equipe: consultor vê a própria rede; administrador vê a rede completa. Usuário (investidor) não tem acesso. */
export const rotasEquipe = (app: FastifyInstance, ctx: Contexto) => {
    app.get("/api/equipe", { preHandler: exigir("consultor", "admin") }, async (req) => {
        const eu = usuarioDe(req);
        if (eu.perfil === "admin") return { escopo: "completa", ...(await redeCompleta(ctx.db)) };
        return { escopo: "propria", ...(await redeDe(ctx.db, eu.id)) };
    });

    app.get("/api/equipe/links", { preHandler: exigir("consultor") }, async (req) => linksDoConsultor(ctx, usuarioDe(req).id));
    app.post<{ Params: { tipo: string } }>("/api/equipe/links/:tipo/renovar", { preHandler: exigir("consultor") }, async (req) => {
        const { tipo } = validar(z.object({ tipo: z.enum(["consultor", "investidor", "unico"]) }), req.params);
        return renovarConvite(ctx, usuarioDe(req), tipo);
    });

    app.get("/api/equipe/comissoes", { preHandler: exigir("consultor") }, async (req) => comissoesDoConsultor(ctx, usuarioDe(req).id));
};
