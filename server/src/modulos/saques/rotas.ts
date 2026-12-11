import type { FastifyInstance } from "fastify";
import type { Contexto } from "../../contexto";
import type { StatusSaque } from "../../db/tipos";
import { exigir, usuarioDe } from "../auth/guardas";
import { analisarSaque, filaDeSaques, meuSaque, pedirSaque } from "./servico";

const STATUS: (StatusSaque | "todos")[] = ["pendente", "aprovado", "pago", "recusado", "todos"];

export const rotasSaques = (app: FastifyInstance, ctx: Contexto) => {
    // investidor saca rendimentos e capital vencido; consultor saca comissões
    const investidor = { preHandler: exigir("usuario", "consultor") };
    const admin = { preHandler: exigir("admin") };

    app.get("/api/saques", investidor, async (req) => meuSaque(ctx, usuarioDe(req)));
    app.post("/api/saques", investidor, async (req, res) => res.status(201).send(await pedirSaque(ctx, usuarioDe(req), req.body)));

    app.get<{ Querystring: { status?: string } }>("/api/admin/saques", admin, async (req) => {
        const status = STATUS.find((s) => s === req.query.status) ?? "pendente";
        return filaDeSaques(ctx, status);
    });
    for (const acao of ["aprovar", "pagar", "recusar"] as const) {
        app.post<{ Params: { id: string } }>(`/api/admin/saques/:id/${acao}`, admin, async (req) => analisarSaque(ctx, usuarioDe(req), req.params.id, acao, req.body ?? {}));
    }
};
