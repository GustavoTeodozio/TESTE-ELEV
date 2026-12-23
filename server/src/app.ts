import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import multipart from "@fastify/multipart";
import Fastify, { type FastifyError } from "fastify";
import type { Contexto } from "./contexto";
import { rotasAdmin } from "./modulos/admin/rotas";
import { carregarSessao } from "./modulos/auth/guardas";
import { rotasAuth } from "./modulos/auth/rotas";
import { MODELO_A_REVISADO } from "./modulos/comissoes/modelo-a";
import { rotasAportes } from "./modulos/comissoes/rotas";
import { rotasConta } from "./modulos/conta/rotas";
import { rotasConvites } from "./modulos/convites/rotas";
import { rotasLotes } from "./modulos/lotes/rotas";
import { rotasNotificacoes } from "./modulos/notificacoes/rotas";
import { rotasPagamentos } from "./modulos/pagamentos/rotas";
import { rotasEquipe } from "./modulos/rede/rotas";
import { rotasSaques } from "./modulos/saques/rotas";
import { rotasCartas } from "./modulos/cartas/rotas";
import { TAMANHO_MAX_DOCUMENTO } from "./shared/arquivo";
import { ErroApp } from "./shared/erros";

/** Redes internas (Docker, Easypanel): só endereços que não vêm da internet podem repassar o IP de quem acessa. */
export const REDES_INTERNAS = "loopback,linklocal,uniquelocal";

/** O que o Fastify recebe em trustProxy: "auto" vira as redes internas em produção e nada fora dela. */
export const proxyConfiavel = (config: Contexto["config"]): boolean | string =>
    // número (quantos proxies) também é aceito pelo Fastify; o tipo dele não declara, daí o "as"
    config.TRUST_PROXY === "auto" ? (config.NODE_ENV === "production" ? REDES_INTERNAS : false) : (config.TRUST_PROXY as boolean | string);

/** Monta o servidor com as dependências recebidas (o mesmo app roda em produção e nos testes). */
export const construirApp = async (ctx: Contexto, opcoes: { log?: boolean } = {}) => {
    const app = Fastify({
        logger: (opcoes.log ?? ctx.config.NODE_ENV === "development") ? { level: "info" } : false,
        bodyLimit: 1024 * 1024,
        // só confia em X-Forwarded-For quando há proxy conhecido à frente (senão o IP dos limites seria forjável)
        trustProxy: proxyConfiavel(ctx.config), // número = quantos proxies (o Fastify aceita)
    });

    // atrás de proxy sem confiar nele, todos teriam o mesmo IP: avisa uma vez no log (não bloqueia nada)
    let avisouProxy = false;
    if (proxyConfiavel(ctx.config) === false) {
        app.addHook("onRequest", async (req) => {
            if (avisouProxy || !req.headers["x-forwarded-for"]) return;
            avisouProxy = true;
            console.warn(
                "Aviso: a API recebe X-Forwarded-For mas TRUST_PROXY=false. Todos os usuários parecem vir do mesmo IP e os limites de login e cadastro valem para todos juntos. Use TRUST_PROXY=auto.",
            );
        });
    }

    // cabeçalhos de segurança: a API só devolve JSON e arquivos, então a CSP é a mais fechada possível
    await app.register(helmet, {
        contentSecurityPolicy: { useDefaults: false, directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"], baseUri: ["'none'"], formAction: ["'none'"] } },
        crossOriginResourcePolicy: { policy: "same-origin" },
        hsts: ctx.config.NODE_ENV === "production" ? { maxAge: 31_536_000, includeSubDomains: true } : false,
        referrerPolicy: { policy: "no-referrer" },
    });
    // CORS explícito: só o frontend (APP_URL e CORS_ORIGENS) pode chamar a API do navegador, com cookies
    await app.register(cors, {
        origin: (origem, cb) => cb(null, !origem || ctx.config.origensPermitidas.includes(origem)),
        credentials: true,
        methods: ["GET", "POST", "PATCH"],
    });
    // contra CSRF: pedidos que alteram dados vindos de navegador precisam ter origem permitida
    app.addHook("onRequest", async (req) => {
        if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") return;
        const origem = req.headers.origin;
        if (origem && !ctx.config.origensPermitidas.includes(origem)) throw new ErroApp(403, "origem_nao_permitida", "Origem não permitida.");
    });

    await app.register(cookie);
    await app.register(multipart, { limits: { fileSize: TAMANHO_MAX_DOCUMENTO, files: 2, fields: 30, fieldSize: 10_000 } });

    app.decorateRequest("usuario", null);
    app.decorateRequest("sessaoId", null);
    app.addHook("onRequest", carregarSessao(ctx));
    // entrou com a senha provisória do e-mail: até criar a própria senha, só pode ver quem é, trocar a senha ou sair
    const LIVRES_NA_TROCA = new Set(["/api/auth/eu", "/api/auth/logout", "/api/conta/senha", "/api/status"]);
    app.addHook("preHandler", async (req) => {
        if (!req.usuario?.trocarSenha) return;
        if (LIVRES_NA_TROCA.has(req.url.split("?")[0]!)) return;
        throw new ErroApp(403, "trocar_senha", "Crie a sua senha nova para continuar.");
    });

    app.setErrorHandler((erro: FastifyError | ErroApp, req, res) => {
        if (erro instanceof ErroApp) {
            return res.status(erro.status).send({ erro: { codigo: erro.codigo, mensagem: erro.message, campos: erro.campos } });
        }
        if ((erro as FastifyError).code === "FST_REQ_FILE_TOO_LARGE") {
            return res.status(413).send({ erro: { codigo: "arquivo_grande", mensagem: "O documento passa de 5 MB.", campos: { documento: "O documento passa de 5 MB." } } });
        }
        const status = (erro as FastifyError).statusCode;
        if (status && status < 500) return res.status(status).send({ erro: { codigo: "requisicao_invalida", mensagem: "Requisição inválida." } });
        req.log.error(erro);
        return res.status(500).send({ erro: { codigo: "erro_interno", mensagem: "Algo deu errado do nosso lado. Tente de novo." } });
    });
    app.setNotFoundHandler((_req, res) => res.status(404).send({ erro: { codigo: "nao_encontrado", mensagem: "Rota não encontrada." } }));

    app.get("/api/status", async () => ({
        ok: true,
        aviso: "ELEV Invest - Rendimento pré fixado de 3% ao mês, com contrato por 12 meses. Liquidez imediata dentro das regras do contrato.",
        plano: MODELO_A_REVISADO.nome,
    }));

    rotasAuth(app, ctx);
    rotasConvites(app, ctx);
    rotasEquipe(app, ctx);
    rotasAportes(app, ctx);
    rotasAdmin(app, ctx);
    rotasSaques(app, ctx);
    rotasCartas(app, ctx);
    rotasConta(app, ctx);
    rotasLotes(app, ctx);
    rotasPagamentos(app, ctx);
    rotasNotificacoes(app, ctx);
    return app;
};
