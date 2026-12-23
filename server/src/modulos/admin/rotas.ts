import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { Contexto } from "../../contexto";
import { lerFormulario } from "../../shared/multipart";
import { validar } from "../../shared/validacao";
import { exigir, usuarioDe } from "../auth/guardas";
import { aprovarSolicitacao, listarBarrados, listarSolicitacoes, recusarSolicitacao } from "../cadastros/servico";
import { estadoDoEnvio, iniciarEnvioATodos } from "../contas/envio-massa";
import { atualizarConta, criarAdministrador, criarContaManual, enviarLinkSenhaPorEmail, gerarLinkSenha, liberarComissaoDeTodas, listarContas } from "../contas/servico";
import { linksGerais, renovarLinkGeral, revogarConvites } from "../convites/servico";
import { lerDocumento } from "../documentos/servico";
import { conferirDocumentos, conferirEPedirATodos, estadoDosPedidos, pedirDocumento } from "../documentos/reenvio";
import { naoEncontrado } from "../../shared/erros";

const FiltroStatus = z.object({ status: z.enum(["pendente", "aprovada", "recusada", "todas"]).default("pendente") });

/** Área administrativa: tudo aqui exige perfil admin (inclusive o documento de identificação). */
export const rotasAdmin = (app: FastifyInstance, ctx: Contexto) => {
    const soAdmin = { preHandler: exigir("admin") };

    app.get("/api/admin/solicitacoes", soAdmin, async (req) => ({ itens: await listarSolicitacoes(ctx, validar(FiltroStatus, req.query).status) }));
    app.get("/api/admin/cadastros-barrados", soAdmin, async () => ({ itens: await listarBarrados(ctx) }));
    app.post<{ Params: { id: string } }>("/api/admin/solicitacoes/:id/aprovar", soAdmin, async (req) => aprovarSolicitacao(ctx, usuarioDe(req), req.params.id, req.body));
    app.post<{ Params: { id: string } }>("/api/admin/solicitacoes/:id/recusar", soAdmin, async (req) => recusarSolicitacao(ctx, usuarioDe(req), req.params.id, req.body));

    app.get("/api/admin/links-gerais", soAdmin, async (req) => linksGerais(ctx, usuarioDe(req)));
    // o tipo no caminho vem dos links antigos por público: hoje é um link geral só
    app.post<{ Params: { tipo: string } }>("/api/admin/links-gerais/:tipo/renovar", soAdmin, async (req) => {
        if (!["unico", "investidor", "consultor"].includes(req.params.tipo)) throw naoEncontrado("Tipo de link inválido.");
        return renovarLinkGeral(ctx, usuarioDe(req));
    });

    app.get("/api/admin/contas", soAdmin, async () => ({ itens: await listarContas(ctx.db) }));
    app.post("/api/admin/contas", soAdmin, async (req, res) => {
        const { campos, arquivo } = await lerFormulario(req);
        return res.status(201).send(await criarContaManual(ctx, usuarioDe(req), campos, arquivo));
    });
    app.post("/api/admin/administradores", soAdmin, async (req, res) => res.status(201).send(await criarAdministrador(ctx, usuarioDe(req), req.body)));
    app.post("/api/admin/contas/liberar-comissao-todas", soAdmin, async (req) => liberarComissaoDeTodas(ctx, usuarioDe(req)));
    // segundo plano: o POST só inicia (202); a tela acompanha pelo GET
    app.post("/api/admin/contas/enviar-acesso-todos", soAdmin, async (req, res) => res.status(202).send(await iniciarEnvioATodos(ctx, usuarioDe(req))));
    app.get("/api/admin/contas/enviar-acesso-todos", soAdmin, async () => ({ envio: estadoDoEnvio(ctx) }));
    app.patch<{ Params: { id: string } }>("/api/admin/contas/:id", soAdmin, async (req) => {
        await atualizarConta(ctx, usuarioDe(req), req.params.id, req.body);
        return { ok: true };
    });
    app.post<{ Params: { id: string } }>("/api/admin/contas/:id/link-senha", soAdmin, async (req) => {
        const conta = await ctx.db.selectFrom("usuarios").select(["id", "status"]).where("id", "=", req.params.id).executeTakeFirst();
        if (!conta || conta.status !== "ativo") throw naoEncontrado("Conta não encontrada.");
        return { linkDefinirSenha: await gerarLinkSenha(ctx, conta.id) };
    });
    app.post<{ Params: { id: string } }>("/api/admin/contas/:id/link-senha/email", soAdmin, async (req) => enviarLinkSenhaPorEmail(ctx, usuarioDe(req), req.params.id));

    app.post<{ Params: { id: string } }>("/api/admin/contas/:id/convites/revogar", soAdmin, async (req) => revogarConvites(ctx, usuarioDe(req), req.params.id));

    // documento com foto que se perdeu: conferir todas as contas e pedir para anexar de novo
    app.post("/api/admin/documentos/conferir", soAdmin, async (req) => conferirDocumentos(ctx, usuarioDe(req)));
    app.post("/api/admin/documentos/pedir-automatico", soAdmin, async (req) => conferirEPedirATodos(ctx, usuarioDe(req)));
    app.get("/api/admin/documentos/pedir-automatico", soAdmin, async () => ({ envio: estadoDosPedidos(ctx) }));
    app.post<{ Params: { id: string } }>("/api/admin/contas/:id/pedir-documento", soAdmin, async (req) => pedirDocumento(ctx, usuarioDe(req), req.params.id));

    app.get<{ Params: { id: string } }>("/api/admin/documentos/:id", soAdmin, async (req, res) => {
        const { doc, conteudo } = await lerDocumento(ctx, req.params.id, usuarioDe(req).id);
        const nome = doc.nome_original.replace(/[^\w.\- ]/g, "_");
        return res
            .header("Content-Type", doc.tipo_mime)
            .header("Content-Disposition", `inline; filename="${nome}"`)
            .header("Cache-Control", "no-store, private")
            .header("X-Content-Type-Options", "nosniff")
            .header("Content-Security-Policy", "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox")
            .send(conteudo);
    });
};
