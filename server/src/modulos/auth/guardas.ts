import type { FastifyReply, FastifyRequest } from "fastify";
import type { Contexto, UsuarioSessao } from "../../contexto";
import type { Perfil } from "../../db/tipos";
import { naoAutenticado, proibido } from "../../shared/erros";
import { COOKIE_SESSAO, sessaoDoToken } from "./servico";

declare module "fastify" {
    interface FastifyRequest {
        usuario: UsuarioSessao | null;
        /** id da sessão atual (para "este aparelho" e para não derrubar a própria sessão) */
        sessaoId: string | null;
    }
}

/** Lê o cookie de sessão em toda requisição e preenche request.usuario. */
export const carregarSessao = (ctx: Contexto) => async (req: FastifyRequest) => {
    const token = req.cookies[COOKIE_SESSAO];
    const sessao = token ? await sessaoDoToken(ctx, token) : null;
    req.usuario = sessao?.usuario ?? null;
    req.sessaoId = sessao?.sessaoId ?? null;
};

/** Exige login e (opcionalmente) um dos perfis. Usado como preHandler nas rotas. */
export const exigir =
    (...perfis: Perfil[]) =>
    async (req: FastifyRequest, _res: FastifyReply) => {
        if (!req.usuario) throw naoAutenticado();
        if (perfis.length && !perfis.includes(req.usuario.perfil)) throw proibido();
    };

/** Atalho com tipo: dentro de rotas protegidas, o usuário existe. */
export const usuarioDe = (req: FastifyRequest): UsuarioSessao => {
    if (!req.usuario) throw naoAutenticado();
    return req.usuario;
};
