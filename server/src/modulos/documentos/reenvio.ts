import type { Contexto, UsuarioSessao } from "../../contexto";
import { type ArquivoRecebido, exigirDocumento } from "../../shared/arquivo";
import { auditar } from "../../shared/auditoria";
import { conflito, ErroApp, naoEncontrado } from "../../shared/erros";
import { agoraIso } from "../../shared/tempo";
import { mensagemDePedidoDocumento } from "../email/mensagens";
import { idsDosAdmins, notificar } from "../notificacoes/servico";
import { guardarDocumento, lerArquivoGuardado } from "./servico";

/**
 * Documento com foto que se perdeu (23/12/2026): o admin confere todas as contas de uma vez,
 * pede para quem está sem o arquivo anexar de novo (e-mail + sino + faixa no topo) e a pessoa envia
 * pelo próprio sistema. Nada fica bloqueado enquanto isso.
 */
export type MotivoFaltando = "ausente" | "ilegivel" | "sem_documento";

/** Confere o arquivo de cada conta de investidor ativa; devolve as que estão sem ele. */
export const conferirDocumentos = async (ctx: Contexto, ator: UsuarioSessao) => {
    const contas = await ctx.db
        .selectFrom("usuarios as u")
        .leftJoin("documentos as d", "d.id", "u.documento_id")
        .select(["u.id", "u.nome", "u.email", "u.documento_pedido_em", "d.chave_armazenamento"])
        .where("u.perfil", "=", "usuario")
        .where("u.status", "=", "ativo")
        .orderBy("u.nome")
        .execute();
    const faltando: { id: string; nome: string; email: string; motivo: MotivoFaltando; pedidoEm: string | null }[] = [];
    for (const c of contas) {
        let motivo: MotivoFaltando | null = null;
        if (!c.chave_armazenamento) motivo = "sem_documento";
        else {
            try {
                await lerArquivoGuardado(ctx, c.chave_armazenamento);
            } catch (e) {
                if (!(e instanceof ErroApp)) throw e;
                motivo = e.codigo === "arquivo_ausente" ? "ausente" : "ilegivel";
            }
        }
        if (motivo) faltando.push({ id: c.id, nome: c.nome, email: c.email, motivo, pedidoEm: c.documento_pedido_em });
    }
    await auditar(ctx.db, { atorId: ator.id, acao: "documentos.conferidos", alvoTipo: "sistema", alvoId: "-", detalhes: { conferidas: contas.length, faltando: faltando.length } });
    return { conferidas: contas.length, faltando, emailLigado: !!ctx.correio };
};

type ContaPedido = { id: string; nome: string; email: string };

/** Marca o pedido na conta e avisa no sino (a faixa do topo aparece na próxima vez que a pessoa abrir o sistema). */
const marcarPedido = async (ctx: Contexto, conta: ContaPedido, agora: string) =>
    ctx.db.transaction().execute(async (trx) => {
        await trx.updateTable("usuarios").set({ documento_pedido_em: agora }).where("id", "=", conta.id).execute();
        await notificar(trx, [conta.id], {
            tipo: "documento_pedido",
            titulo: "Envie de novo seu documento com foto",
            texto: "Precisamos do seu documento com foto (RG ou CNH) de novo. Use o botão no topo da tela para anexar.",
            link: "/",
        });
    });

/** Manda o e-mail do pedido; devolve se saiu (falha fica na auditoria). */
const enviarEmailPedido = async (ctx: Contexto, ator: UsuarioSessao, conta: ContaPedido): Promise<"enviado" | "desligado" | "falhou"> => {
    if (!ctx.correio) return "desligado";
    try {
        await ctx.correio.enviar(mensagemDePedidoDocumento({ nome: conta.nome, email: conta.email, appUrl: ctx.config.APP_URL }));
        return "enviado";
    } catch (e) {
        await auditar(ctx.db, { atorId: ator.id, acao: "documento.pedido_email_falhou", alvoTipo: "usuario", alvoId: conta.id, detalhes: { erro: String((e as Error)?.message ?? e).slice(0, 200) } }).catch(() => {});
        return "falhou";
    }
};

/** Admin pede para a pessoa anexar o documento de novo: marca o pedido, avisa no sino e por e-mail (se o SMTP estiver ligado). */
export const pedirDocumento = async (ctx: Contexto, ator: UsuarioSessao, contaId: string) => {
    const conta = await ctx.db.selectFrom("usuarios").select(["id", "nome", "email", "perfil", "status"]).where("id", "=", contaId).executeTakeFirst();
    if (!conta || conta.perfil !== "usuario" || conta.status !== "ativo") throw naoEncontrado("Conta não encontrada.");
    const agora = agoraIso();
    await marcarPedido(ctx, conta, agora);
    const email = await enviarEmailPedido(ctx, ator, conta);
    await auditar(ctx.db, { atorId: ator.id, acao: "documento.pedido", alvoTipo: "usuario", alvoId: conta.id, detalhes: { email } });
    return { id: conta.id, pedidoEm: agora, email };
};

// ---------- automático: conferir e pedir a todos de uma vez ----------

/** Andamento dos e-mails do pedido automático (na memória da API, como o "Enviar acesso a todos"). */
export type EnvioPedidos = { iniciadoEm: string; terminadoEm: string | null; total: number; enviados: number; falhas: { nome: string; email: string }[] };
const envios = new WeakMap<Contexto, EnvioPedidos>();
export const estadoDosPedidos = (ctx: Contexto): EnvioPedidos | null => envios.get(ctx) ?? null;
const esperar = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

/**
 * Um clique: confere todas as contas e pede o documento para quem está sem ele e ainda não recebeu o pedido.
 * O pedido (sino + faixa) é marcado na hora; os e-mails saem em segundo plano, um a um, com a pausa de
 * EMAIL_INTERVALO_MS (limite do provedor). Quem já tinha pedido não recebe outro e-mail.
 */
export const conferirEPedirATodos = async (ctx: Contexto, ator: UsuarioSessao) => {
    const atual = envios.get(ctx);
    if (atual && !atual.terminadoEm) throw conflito("envio_em_andamento", `Ainda estão saindo os e-mails do pedido anterior (${atual.enviados + atual.falhas.length} de ${atual.total}). Espere terminar.`);
    const conferencia = await conferirDocumentos(ctx, ator);
    const alvo = conferencia.faltando.filter((c) => !c.pedidoEm);
    const agora = agoraIso();
    for (const c of alvo) await marcarPedido(ctx, c, agora);
    await auditar(ctx.db, { atorId: ator.id, acao: "documento.pedido_automatico", alvoTipo: "sistema", alvoId: "-", detalhes: { conferidas: conferencia.conferidas, faltando: conferencia.faltando.length, pedidos: alvo.length } });

    let envio: EnvioPedidos | null = null;
    if (ctx.correio && alvo.length) {
        const estado: EnvioPedidos = { iniciadoEm: agora, terminadoEm: null, total: alvo.length, enviados: 0, falhas: [] };
        envio = estado;
        envios.set(ctx, estado);
        void (async () => {
            for (const [i, c] of alvo.entries()) {
                if (i > 0 && ctx.config.EMAIL_INTERVALO_MS) await esperar(ctx.config.EMAIL_INTERVALO_MS);
                if ((await enviarEmailPedido(ctx, ator, c)) === "enviado") estado.enviados++;
                else estado.falhas.push({ nome: c.nome, email: c.email });
            }
            estado.terminadoEm = agoraIso();
        })().catch((e) => {
            estado.terminadoEm = agoraIso();
            console.error("Envio dos pedidos de documento parou:", e);
        });
    }
    return {
        conferidas: conferencia.conferidas,
        faltando: conferencia.faltando.map((c) => (c.pedidoEm ? c : { ...c, pedidoEm: agora })),
        emailLigado: conferencia.emailLigado,
        pedidosNovos: alvo.length,
        jaPedidos: conferencia.faltando.length - alvo.length,
        envio,
    };
};

/** A própria pessoa: há um pedido para anexar o documento? */
export const meuPedidoDocumento = async (ctx: Contexto, eu: UsuarioSessao) => {
    const u = await ctx.db.selectFrom("usuarios").select("documento_pedido_em").where("id", "=", eu.id).executeTakeFirst();
    return { pedidoEm: u?.documento_pedido_em ?? null };
};

/** A pessoa anexa o documento de novo (só quando o admin pediu). O novo substitui o antigo na conta. */
export const reenviarDocumento = async (ctx: Contexto, eu: UsuarioSessao, arquivo: ArquivoRecebido | null) => {
    const conta = await ctx.db.selectFrom("usuarios").select(["id", "documento_id", "documento_pedido_em"]).where("id", "=", eu.id).executeTakeFirstOrThrow();
    if (!conta.documento_pedido_em) throw conflito("documento_nao_pedido", "Não há pedido de documento para a sua conta.");
    const documento = exigirDocumento(arquivo);
    const guardado = await guardarDocumento(ctx, documento);
    try {
        await ctx.db.transaction().execute(async (trx) => {
            await trx.insertInto("documentos").values(guardado.registro).execute();
            await trx.updateTable("usuarios").set({ documento_id: guardado.id, documento_pedido_em: null, atualizado_em: agoraIso() }).where("id", "=", eu.id).execute();
            await auditar(trx, { atorId: eu.id, acao: "documento.reenviado", alvoTipo: "usuario", alvoId: eu.id, detalhes: { documentoId: guardado.id, substituiu: conta.documento_id } });
            await notificar(trx, await idsDosAdmins(trx), { tipo: "documento_reenviado", titulo: "Documento enviado de novo", texto: `${eu.nome} anexou o documento com foto.`, link: "/admin/cadastros" });
        });
    } catch (e) {
        await guardado.desfazer();
        throw e;
    }
    return { pedidoEm: null };
};
