import type { FastifyInstance } from "fastify";
import type { Contexto } from "../../contexto";
import { naoAutenticado } from "../../shared/erros";
import { tokenSenhaValido } from "../contas/servico";
import { pedirRecuperacao } from "./recuperar";
import { COOKIE_SESSAO, definirSenha, entrar, sair } from "./servico";

export const rotasAuth = (app: FastifyInstance, ctx: Contexto) => {
    app.post("/api/auth/login", async (req, res) => {
        const { token, expiraEm, usuario } = await entrar(ctx, req.body, req.ip, req.headers["user-agent"]);
        res.setCookie(COOKIE_SESSAO, token, {
            httpOnly: true,
            sameSite: "lax",
            secure: ctx.config.cookieSeguro,
            path: "/",
            expires: new Date(expiraEm),
        });
        return { usuario };
    });

    app.post("/api/auth/logout", async (req, res) => {
        const token = req.cookies[COOKIE_SESSAO];
        if (token) await sair(ctx, token);
        res.clearCookie(COOKIE_SESSAO, { path: "/" });
        return { ok: true };
    });

    app.get("/api/auth/eu", async (req) => {
        if (!req.usuario) throw naoAutenticado();
        return { usuario: req.usuario };
    });

    app.get<{ Params: { token: string } }>("/api/auth/senha/:token", async (req) => {
        const t = await tokenSenhaValido(ctx.db, req.params.token);
        return { nome: t.nome, email: t.email };
    });

    app.post("/api/auth/senha", async (req) => definirSenha(ctx, req.body));
    // "Esqueci minha senha": sempre 202, exista ou não a conta
    app.post("/api/auth/recuperar", async (req, res) => res.status(202).send(await pedirRecuperacao(ctx, req.body, req.ip)));
};
