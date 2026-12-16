import type { FastifyInstance } from "fastify";
import type { Contexto } from "../../contexto";
import { z } from "zod";
import { validar } from "../../shared/validacao";
import { exigir, usuarioDe } from "../auth/guardas";
import { comissoesDoConsultor } from "../comissoes/servico";
import { linksDoConsultor, renovarConvite } from "../convites/servico";
import { redeCompleta, redeDe } from "./servico";

/** Minha equipe: toda conta vê a própria rede (perfil único); o administrador vê a rede completa. */
export const rotasEquipe = (app: FastifyInstance, ctx: Contexto) => {
    app.get("/api/equipe", { preHandler: exigir("usuario", "admin") }, async (req) => {
        const eu = usuarioDe(req);
        if (eu.perfil === "admin") return { escopo: "completa", ...(await redeCompleta(ctx.db)) };
        return { escopo: "propria", ...(await redeDe(ctx.db, eu.id)) };
    });

    app.get("/api/equipe/links", { preHandler: exigir("usuario") }, async (req) => linksDoConsultor(ctx, usuarioDe(req).id));
    // o tipo no caminho vem dos links antigos por público: hoje é um link só, e renovar troca todos
    app.post("/api/equipe/links/:tipo/renovar", { preHandler: exigir("usuario") }, async (req) => {
        validar(z.object({ tipo: z.enum(["unico", "investidor", "consultor"]) }), req.params);
        return renovarConvite(ctx, usuarioDe(req));
    });

    app.get("/api/equipe/comissoes", { preHandler: exigir("usuario") }, async (req) => comissoesDoConsultor(ctx, usuarioDe(req).id));
};
