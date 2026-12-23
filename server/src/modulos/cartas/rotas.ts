import type { FastifyInstance } from "fastify";
import type { Contexto } from "../../contexto";
import { lerFormulario } from "../../shared/multipart";
import { exigir, usuarioDe } from "../auth/guardas";
import { anexarCarta, baixarCarta, type FiltroCartas, filaDeCartas, minhasCartas, pedirCarta, recusarCarta } from "./servico";

const FILTROS: FiltroCartas[] = ["pendente", "disponivel", "recusada", "todas"];

export const rotasCartas = (app: FastifyInstance, ctx: Contexto) => {
    const investidor = { preHandler: exigir("usuario") };
    const quem = { preHandler: exigir("usuario", "admin") };
    const admin = { preHandler: exigir("admin") };

    app.get("/api/cartas-fianca", investidor, async (req) => minhasCartas(ctx, usuarioDe(req)));
    app.post("/api/cartas-fianca", investidor, async (req, res) => res.status(201).send(await pedirCarta(ctx, usuarioDe(req), req.body)));
    app.get<{ Params: { id: string } }>("/api/cartas-fianca/:id/pdf", quem, async (req, res) => {
        const arquivo = await baixarCarta(ctx, usuarioDe(req), req.params.id);
        return res
            .header("Content-Type", "application/pdf")
            .header("Content-Disposition", `attachment; filename="${arquivo.nome}"`)
            .header("Cache-Control", "no-store, private")
            .header("X-Content-Type-Options", "nosniff")
            .send(arquivo.conteudo);
    });

    app.get<{ Querystring: { status?: string } }>("/api/admin/cartas-fianca", admin, async (req) => {
        const status = FILTROS.find((s) => s === req.query.status) ?? "pendente";
        return filaDeCartas(ctx, status);
    });
    app.post<{ Params: { id: string } }>("/api/admin/cartas-fianca/:id/anexar", admin, async (req) => {
        const { arquivo } = await lerFormulario(req);
        return anexarCarta(ctx, usuarioDe(req), req.params.id, arquivo);
    });
    app.post<{ Params: { id: string } }>("/api/admin/cartas-fianca/:id/recusar", admin, async (req) => recusarCarta(ctx, usuarioDe(req), req.params.id, req.body ?? {}));
};
