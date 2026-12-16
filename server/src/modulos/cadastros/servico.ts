import { sql } from "kysely";
import { z } from "zod";
import type { Contexto, UsuarioSessao } from "../../contexto";
import { ehPostgres } from "../../db/conexao";
import type { StatusSolicitacao } from "../../db/tipos";
import { type ArquivoRecebido, validarFormularioComDocumento } from "../../shared/arquivo";
import { auditar } from "../../shared/auditoria";
import { conflito, ehViolacaoUnica, ErroApp, erroValidacao, naoEncontrado } from "../../shared/erros";
import { consumirLimite, DIA, HORA } from "../../shared/limites";
import { novoId } from "../../shared/ids";
import { agoraIso } from "../../shared/tempo";
import { validar } from "../../shared/validacao";
import { contaExistente, gerarLinkSenha } from "../contas/servico";
import { garantirConvites, validarConvite } from "../convites/servico";
import { guardarDocumento } from "../documentos/servico";
import { validarIndicador } from "../rede/servico";
import { AVISO_PRIVACIDADE_VERSAO, EsquemaConsentimentoTitular, EsquemaDadosPessoais, paraColunas } from "./dados-pessoais";

export type OrigemRequisicao = { ip: string; userAgent: string };

const LIMITE_EXCEDIDO = "Recebemos muitos cadastros deste endereço ou deste link hoje. Tente de novo amanhã ou fale com quem te convidou.";

/** Limite de envios do formulário (com ou sem erro), checado antes de ler o arquivo. */
export const limitarTentativasDeCadastro = (ctx: Contexto, ip: string) =>
    consumirLimite(ctx.db, `cadastro-tentativa:${ip}`, ctx.config.LIMITE_CADASTRO_TENTATIVAS_IP_HORA, HORA, "Muitas tentativas de envio. Aguarde um pouco e tente de novo.");

/**
 * Formulário enviado por um link de convite. Só cria uma solicitação PENDENTE:
 * a conta passa a existir quando o administrador aprova.
 *
 * Resposta neutra: se o CPF ou o e-mail já têm conta ou cadastro em análise, a resposta é igual à de sucesso
 * (com um protocolo qualquer) e nada é gravado. Assim o formulário público não serve para descobrir quem é cliente.
 */
export const enviarCadastroPorConvite = async (
    ctx: Contexto,
    codigo: string,
    campos: Record<string, string>,
    arquivo: ArquivoRecebido | null,
    origem: OrigemRequisicao,
) => {
    const convite = await validarConvite(ctx.db, codigo);
    const { dados, documento } = validarFormularioComDocumento(
        () => validar(EsquemaDadosPessoais.extend(EsquemaConsentimentoTitular.shape), campos),
        arquivo,
    );
    // o perfil pedido é a escolha da pessoa ("Quero investir" / "Quero ser consultor"); sem escolha, vale o tipo do link.
    // O vínculo não muda com a escolha: vem do link. O admin confirma o perfil na aprovação.
    const { perfilDesejado } = validar(z.object({ perfilDesejado: z.enum(["consultor", "usuario"], "Escolha se você quer investir ou ser consultor.").optional() }), {
        perfilDesejado: campos.perfilDesejado || undefined,
    });
    const perfilSolicitado = perfilDesejado ?? (convite.tipo === "consultor" ? "consultor" : "usuario");

    // limites de cadastros por IP e por link (contam também os duplicados, para a resposta não variar)
    await consumirLimite(ctx.db, `cadastro-ip:${origem.ip}`, ctx.config.LIMITE_CADASTROS_IP_DIA, DIA, LIMITE_EXCEDIDO);
    const limiteDoLink = convite.origem === "geral" ? ctx.config.LIMITE_CADASTROS_GERAL_DIA : ctx.config.LIMITE_CADASTROS_CONVITE_DIA;
    await consumirLimite(ctx.db, `cadastro-convite:${convite.id}`, limiteDoLink, DIA, LIMITE_EXCEDIDO);

    const neutra = async (motivo: string) => {
        await auditar(ctx.db, { atorId: null, acao: "cadastro.duplicado_ignorado", alvoTipo: "convite", alvoId: convite.id, detalhes: { motivo } });
        return { protocolo: novoId().slice(0, 8).toUpperCase(), tipo: convite.tipo };
    };

    let existente: Awaited<ReturnType<typeof contaExistente>>;
    try {
        existente = await contaExistente(ctx.db, dados.cpf, dados.email);
    } catch (e) {
        if (e instanceof ErroApp && e.status === 409) return neutra("cpf_e_email_de_contas_diferentes");
        throw e;
    }
    if (existente) {
        await ctx.antivirus.verificar(documento.conteudo); // mesmo trabalho do caminho normal (tempo de resposta parecido)
        return neutra("conta_existente");
    }
    const pendente = await ctx.db
        .selectFrom("solicitacoes_cadastro")
        .select("id")
        .where("status", "=", "pendente")
        .where((eb) => eb.or([eb("cpf", "=", dados.cpf), eb("email", "=", dados.email)]))
        .executeTakeFirst();
    if (pendente) {
        await ctx.antivirus.verificar(documento.conteudo);
        return neutra("cadastro_em_analise");
    }

    const doc = await guardarDocumento(ctx, documento);
    const id = novoId();
    const agora = agoraIso();
    try {
        await ctx.db.transaction().execute(async (trx) => {
            await trx.insertInto("documentos").values(doc.registro).execute();
            await trx
                .insertInto("solicitacoes_cadastro")
                .values({
                    id,
                    convite_id: convite.origem === "consultor" ? convite.id : null,
                    convite_geral_id: convite.origem === "geral" ? convite.id : null,
                    indicador_id: convite.indicador_id, // quem convidou vem do convite, nunca do formulário (link geral: o admin dono do link)
                    perfil_solicitado: perfilSolicitado,
                    ...paraColunas(dados),
                    cpf: dados.cpf,
                    documento_id: doc.id,
                    status: "pendente",
                    motivo_recusa: null,
                    usuario_id: null,
                    analisado_por: null,
                    analisado_em: null,
                    criado_em: agora,
                    consentimento_versao: AVISO_PRIVACIDADE_VERSAO,
                    consentimento_em: agora,
                    consentimento_origem: "titular",
                    consentimento_ip: origem.ip,
                    consentimento_user_agent: origem.userAgent.slice(0, 300),
                })
                .execute();
        });
    } catch (e) {
        await doc.desfazer();
        if (ehViolacaoUnica(e)) return neutra("cadastro_em_analise_concorrente");
        throw e;
    }
    return { protocolo: id.slice(0, 8).toUpperCase(), tipo: convite.tipo };
};

export const listarSolicitacoes = (ctx: Contexto, status: StatusSolicitacao | "todas") => {
    let q = ctx.db
        .selectFrom("solicitacoes_cadastro as s")
        .leftJoin("usuarios as i", "i.id", "s.indicador_id")
        .select([
            "s.id",
            "s.status",
            "s.perfil_solicitado as perfilSolicitado",
            "s.nome",
            "s.cpf",
            "s.email",
            "s.data_nascimento as dataNascimento",
            "s.logradouro",
            "s.numero",
            "s.complemento",
            "s.bairro",
            "s.cidade",
            "s.uf",
            "s.cep",
            "s.documento_id as documentoId",
            "s.indicador_id as indicadorId",
            "i.nome as indicadorNome",
            sql<"convite" | "link_geral">`case when s.convite_geral_id is null then 'convite' else 'link_geral' end`.as("origem"),
            "s.usuario_id as usuarioId",
            "s.motivo_recusa as motivoRecusa",
            "s.criado_em as criadoEm",
            "s.consentimento_versao as consentimentoVersao",
            "s.consentimento_em as consentimentoEm",
            "s.analisado_em as analisadoEm",
        ])
        .orderBy("s.criado_em", "desc");
    if (status !== "todas") q = q.where("s.status", "=", status);
    return q.execute();
};

const EsquemaAprovacao = z
    .object({
        perfil: z.enum(["consultor", "usuario"]).optional(),
        /** Só para cadastros do link geral: passa a conta para este consultor (sem ele, fica com o admin dono do link). */
        indicadorId: z.string().min(1).nullable().optional(),
    })
    .default({});
/** Admin (ativo) que criou o link geral. Para cadastros feitos antes de o link geral ligar a pessoa ao admin. */
const donoDoLinkGeral = async (db: Parameters<typeof validarIndicador>[0], conviteGeralId: string) => {
    const r = await db
        .selectFrom("convites_gerais as g")
        .innerJoin("usuarios as a", "a.id", "g.criado_por")
        .select("a.id")
        .where("g.id", "=", conviteGeralId)
        .where("a.perfil", "=", "admin")
        .where("a.status", "=", "ativo")
        .executeTakeFirst();
    return r?.id ?? null;
};
const EsquemaRecusa = z.object({ motivo: z.string({ error: "Informe o motivo." }).trim().min(3, "Informe o motivo.").max(500) });

/**
 * Aprova a solicitação: cria (ou reaproveita) a conta e confirma o vínculo com quem convidou.
 * Idempotente: aprovar de novo devolve a mesma conta e o mesmo vínculo, sem criar nada.
 */
export const aprovarSolicitacao = async (ctx: Contexto, ator: UsuarioSessao, solicitacaoId: string, corpo: unknown) => {
    const { perfil: perfilEscolhido, indicadorId: indicadorEscolhido } = validar(EsquemaAprovacao, corpo ?? {});

    const resultado = await ctx.db.transaction().execute(async (trx) => {
        // no Postgres, trava a linha: dois cliques em "Aprovar" ao mesmo tempo esperam um pelo outro (no SQLite já é assim)
        const sol = await trx
            .selectFrom("solicitacoes_cadastro")
            .selectAll()
            .where("id", "=", solicitacaoId)
            .$if(ehPostgres(trx), (q) => q.forUpdate())
            .executeTakeFirst();
        if (!sol) throw naoEncontrado("Solicitação não encontrada.");
        if (sol.status === "aprovada" && sol.usuario_id) return { contaId: sol.usuario_id, jaAprovada: true, nova: false };
        if (sol.status === "recusada") throw conflito("solicitacao_recusada", "Esta solicitação já foi recusada.");

        const perfil = perfilEscolhido ?? sol.perfil_solicitado;
        // convite de consultor: o vínculo vem do convite e não muda aqui.
        // link geral: fica com o admin dono do link, a não ser que o admin escolha um consultor.
        const doLinkGeral = sol.convite_geral_id !== null;
        if (!doLinkGeral && indicadorEscolhido !== undefined && indicadorEscolhido !== sol.indicador_id) {
            throw erroValidacao({ indicadorId: "Este cadastro veio pelo link de um consultor: o indicador não pode ser trocado na aprovação." });
        }
        const indicadorId = doLinkGeral ? (indicadorEscolhido ?? sol.indicador_id ?? (await donoDoLinkGeral(trx, sol.convite_geral_id!))) : sol.indicador_id;
        const existente = await contaExistente(trx, sol.cpf, sol.email);
        const agora = agoraIso();
        let contaId: string;
        let nova = false;

        if (existente) {
            // a pessoa já tem conta (ex.: criada manualmente enquanto o pedido esperava): não duplica
            contaId = existente.id;
            if (indicadorId && !existente.indicador_id && existente.perfil !== "admin" && existente.id !== indicadorId) {
                await validarIndicador(trx, { contaId, perfil: existente.perfil, indicadorId });
                await trx.updateTable("usuarios").set({ indicador_id: indicadorId, atualizado_em: agora }).where("id", "=", contaId).execute();
            }
        } else {
            contaId = novoId();
            nova = true;
            await validarIndicador(trx, { contaId, perfil, indicadorId });
            await trx
                .insertInto("usuarios")
                .values({
                    id: contaId,
                    nome: sol.nome,
                    cpf: sol.cpf,
                    email: sol.email,
                    data_nascimento: sol.data_nascimento,
                    logradouro: sol.logradouro,
                    numero: sol.numero,
                    complemento: sol.complemento,
                    bairro: sol.bairro,
                    cidade: sol.cidade,
                    uf: sol.uf,
                    cep: sol.cep,
                    perfil,
                    status: "ativo",
                    indicador_id: indicadorId,
                    senha_hash: null,
                    documento_id: sol.documento_id,
                    origem: "convite",
                    criado_em: agora,
                    atualizado_em: agora,
                    consentimento_versao: sol.consentimento_versao,
                    consentimento_em: sol.consentimento_em,
                    consentimento_origem: sol.consentimento_origem,
                })
                .execute();
            if (perfil === "consultor") await garantirConvites(trx, contaId, ctx.config.CONVITE_DIAS);
        }

        await trx
            .updateTable("solicitacoes_cadastro")
            .set({ status: "aprovada", usuario_id: contaId, indicador_id: indicadorId, analisado_por: ator.id, analisado_em: agora })
            .where("id", "=", sol.id)
            .execute();
        await auditar(trx, { atorId: ator.id, acao: "cadastro.aprovado", alvoTipo: "solicitacao", alvoId: sol.id, detalhes: { contaId, perfil, indicadorId } });
        return { contaId, jaAprovada: false, nova };
    });

    const conta = await ctx.db
        .selectFrom("usuarios as u")
        .leftJoin("usuarios as i", "i.id", "u.indicador_id")
        .select(["u.id", "u.nome", "u.email", "u.perfil", "u.senha_hash", "u.indicador_id as indicadorId", "i.nome as indicadorNome"])
        .where("u.id", "=", resultado.contaId)
        .executeTakeFirstOrThrow();
    const { senha_hash, ...publico } = conta;
    // link para definir a senha só na primeira aprovação de uma conta sem senha (depois: "gerar novo link")
    const linkDefinirSenha = !resultado.jaAprovada && !senha_hash ? await gerarLinkSenha(ctx, conta.id) : null;
    return { conta: publico, jaAprovada: resultado.jaAprovada, linkDefinirSenha };
};

export const recusarSolicitacao = async (ctx: Contexto, ator: UsuarioSessao, solicitacaoId: string, corpo: unknown) => {
    const { motivo } = validar(EsquemaRecusa, corpo);
    const sol = await ctx.db.selectFrom("solicitacoes_cadastro").select(["id", "status"]).where("id", "=", solicitacaoId).executeTakeFirst();
    if (!sol) throw naoEncontrado("Solicitação não encontrada.");
    if (sol.status === "aprovada") throw conflito("solicitacao_aprovada", "Esta solicitação já foi aprovada.");
    if (sol.status === "recusada") return { jaRecusada: true };
    if (!motivo) throw erroValidacao({ motivo: "Informe o motivo." });
    await ctx.db.transaction().execute(async (trx) => {
        const r = await trx
            .updateTable("solicitacoes_cadastro")
            .set({ status: "recusada", motivo_recusa: motivo, analisado_por: ator.id, analisado_em: agoraIso() })
            .where("id", "=", sol.id)
            .where("status", "=", "pendente") // aprovada por outra pessoa no meio do caminho: não recusa
            .executeTakeFirst();
        if (!Number(r.numUpdatedRows)) throw conflito("solicitacao_aprovada", "Esta solicitação acabou de ser analisada por outra pessoa.");
        await auditar(trx, { atorId: ator.id, acao: "cadastro.recusado", alvoTipo: "solicitacao", alvoId: sol.id, detalhes: { motivo } });
    });
    return { jaRecusada: false };
};
