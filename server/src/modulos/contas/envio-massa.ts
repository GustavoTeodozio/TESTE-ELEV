import type { Contexto, UsuarioSessao } from "../../contexto";
import { auditar } from "../../shared/auditoria";
import { conflito } from "../../shared/erros";
import { agoraIso } from "../../shared/tempo";
import { mensagemDeSenha } from "../email/mensagens";
import { gerarLinkSenha } from "./servico";

/**
 * "Enviar acesso a todos" em segundo plano: o clique só inicia; os e-mails saem um a um, com a pausa de
 * EMAIL_INTERVALO_MS entre eles (limite do provedor), e a tela acompanha o andamento.
 * O andamento fica na memória da API: se ela reiniciar no meio, o envio para e o admin pode começar de novo
 * (cada envio gera um link novo, que invalida o anterior da mesma pessoa).
 */
export type EstadoEnvio = {
    iniciadoEm: string;
    terminadoEm: string | null;
    total: number;
    enviados: number;
    falhas: { nome: string; email: string }[];
};

/** Um envio por API (no app de testes, um por contexto). */
const envios = new WeakMap<Contexto, EstadoEnvio>();

export const estadoDoEnvio = (ctx: Contexto): EstadoEnvio | null => envios.get(ctx) ?? null;

const esperar = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

export const iniciarEnvioATodos = async (ctx: Contexto, ator: UsuarioSessao): Promise<EstadoEnvio> => {
    const correio = ctx.correio;
    if (!correio) throw conflito("email_desligado", "O envio de e-mail está desligado no servidor (falta configurar o SMTP). Gere o link de cada conta pelo botão da chave.");
    const atual = envios.get(ctx);
    if (atual && !atual.terminadoEm) throw conflito("envio_em_andamento", `Já há um envio em andamento (${atual.enviados + atual.falhas.length} de ${atual.total}). Espere terminar.`);

    const contas = await ctx.db.selectFrom("usuarios").select(["id", "nome", "email"]).where("perfil", "=", "usuario").where("status", "=", "ativo").orderBy("nome").execute();
    const estado: EstadoEnvio = { iniciadoEm: agoraIso(), terminadoEm: null, total: contas.length, enviados: 0, falhas: [] };
    envios.set(ctx, estado);
    await auditar(ctx.db, { atorId: ator.id, acao: "acesso.email_todos_iniciado", alvoTipo: "usuario", alvoId: ator.id, detalhes: { total: contas.length } });

    void (async () => {
        for (const [i, c] of contas.entries()) {
            if (i > 0 && ctx.config.EMAIL_INTERVALO_MS) await esperar(ctx.config.EMAIL_INTERVALO_MS);
            try {
                await correio.enviar(mensagemDeSenha({ nome: c.nome, email: c.email, link: await gerarLinkSenha(ctx, c.id) }));
                estado.enviados++;
            } catch (e) {
                estado.falhas.push({ nome: c.nome, email: c.email });
                await auditar(ctx.db, { atorId: ator.id, acao: "acesso.email_falhou", alvoTipo: "usuario", alvoId: c.id, detalhes: { erro: String((e as Error)?.message ?? e).slice(0, 200) } }).catch(() => {});
            }
        }
        estado.terminadoEm = agoraIso();
        await auditar(ctx.db, { atorId: ator.id, acao: "acesso.email_todos", alvoTipo: "usuario", alvoId: ator.id, detalhes: { enviados: estado.enviados, falhas: estado.falhas.length } }).catch(() => {});
    })().catch((e) => {
        // erro inesperado (ex.: banco fora do ar): o envio para e a tela mostra até onde foi
        estado.terminadoEm = agoraIso();
        console.error("Envio de acesso a todos parou:", e);
    });
    return estado;
};
