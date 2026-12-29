import type { FastifyInstance } from "fastify";
import type { Contexto } from "../../contexto";
import { lerFormulario } from "../../shared/multipart";
import { exigir, usuarioDe } from "../auth/guardas";
import { meuPedidoDocumento, reenviarDocumento } from "../documentos/reenvio";
import { desconectarAparelho, meusDados, minhaConta, pedirAoTitular, salvarNotificacoes, salvarPerfil, trocarChavePix, trocarSenha } from "./servico";
import { escolherSonho, meuSonho } from "./sonho";

/** Configurações da própria conta: qualquer pessoa logada, sobre os próprios dados. */
export const rotasConta = (app: FastifyInstance, ctx: Contexto) => {
    const logado = { preHandler: exigir() };

    app.get("/api/conta", logado, async (req) => minhaConta(ctx, usuarioDe(req), req.sessaoId));
    app.patch("/api/conta/perfil", logado, async (req) => salvarPerfil(ctx, usuarioDe(req), req.body));
    app.post("/api/conta/senha", logado, async (req) => trocarSenha(ctx, usuarioDe(req), req.sessaoId, req.body));
    app.post<{ Params: { id: string } }>("/api/conta/aparelhos/:id/desconectar", logado, async (req) => desconectarAparelho(ctx, usuarioDe(req), req.sessaoId, req.params.id));
    // o admin pediu o documento com foto de novo: a pessoa vê o pedido e anexa por aqui
    app.get("/api/conta/documento", logado, async (req) => meuPedidoDocumento(ctx, usuarioDe(req)));
    app.post("/api/conta/documento", logado, async (req) => {
        const { arquivo } = await lerFormulario(req);
        return reenviarDocumento(ctx, usuarioDe(req), arquivo);
    });
    // "Seu sonho está chegando" (Visão geral): a pergunta e a barra
    app.get("/api/conta/sonho", logado, async (req) => meuSonho(ctx, usuarioDe(req)));
    app.patch("/api/conta/sonho", logado, async (req) => escolherSonho(ctx, usuarioDe(req), req.body));
    app.patch("/api/conta/pix", logado, async (req) => trocarChavePix(ctx, usuarioDe(req), req.body));
    app.patch("/api/conta/notificacoes", logado, async (req) => salvarNotificacoes(ctx, usuarioDe(req), req.body));
    app.get("/api/conta/dados", logado, async (req, res) => {
        res.header("Content-Disposition", `attachment; filename="meus-dados-elev-${new Date().toISOString().slice(0, 10)}.json"`);
        return meusDados(ctx, usuarioDe(req));
    });
    app.post("/api/conta/encerramento", logado, async (req, res) => res.status(201).send(await pedirAoTitular(ctx, usuarioDe(req), "encerramento")));
    app.post("/api/conta/revogacao", logado, async (req, res) => res.status(201).send(await pedirAoTitular(ctx, usuarioDe(req), "revogacao")));
};
