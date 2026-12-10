import type { FastifyInstance } from "fastify";
import type { Contexto } from "../../contexto";
import { lerFormulario } from "../../shared/multipart";
import { AVISO_PRIVACIDADE_VERSAO } from "../cadastros/dados-pessoais";
import { enviarCadastroPorConvite, limitarTentativasDeCadastro } from "../cadastros/servico";
import { validarConvite } from "./servico";

/** Rotas públicas do convite: quem abre o link não tem conta ainda. */
export const rotasConvites = (app: FastifyInstance, ctx: Contexto) => {
    app.get<{ Params: { codigo: string } }>("/api/convites/:codigo", async (req) => {
        const c = await validarConvite(ctx.db, req.params.codigo);
        // escolhePerfil: a pessoa diz se quer investir ou ser consultor (o tipo do link só sugere)
        return { tipo: c.tipo, escolhePerfil: true, linkGeral: c.origem === "geral", convidadoPor: c.consultor_nome ?? "ELEV Investing", avisoPrivacidadeVersao: AVISO_PRIVACIDADE_VERSAO };
    });

    app.post<{ Params: { codigo: string } }>("/api/convites/:codigo/cadastro", async (req, res) => {
        // antes de ler o arquivo: limite de tentativas por IP e convite válido
        await limitarTentativasDeCadastro(ctx, req.ip);
        await validarConvite(ctx.db, req.params.codigo);
        const { campos, arquivo } = await lerFormulario(req);
        const r = await enviarCadastroPorConvite(ctx, req.params.codigo, campos, arquivo, { ip: req.ip, userAgent: req.headers["user-agent"] ?? "" });
        return res.status(201).send(r);
    });
};
