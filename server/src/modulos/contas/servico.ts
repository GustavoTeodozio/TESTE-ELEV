import type { Kysely } from "kysely";
import { z } from "zod";
import type { Contexto, UsuarioSessao } from "../../contexto";
import type { BancoDeDados, Perfil } from "../../db/tipos";
import { type ArquivoRecebido, validarFormularioComDocumento } from "../../shared/arquivo";
import { auditar } from "../../shared/auditoria";
import { conflito, ehViolacaoUnica, ErroApp, erroValidacao, naoEncontrado } from "../../shared/erros";
import { hashToken, novoId, novoToken } from "../../shared/ids";
import { gerarHashSenha, gerarSenhaProvisoria } from "../../shared/senha";
import { agoraIso, daquiHoras } from "../../shared/tempo";
import { validar } from "../../shared/validacao";
import { AVISO_PRIVACIDADE_VERSAO, EsquemaConsentimentoDeclarado, EsquemaDadosPessoais, paraColunas } from "../cadastros/dados-pessoais";
import { garantirConvites } from "../convites/servico";
import { guardarDocumento } from "../documentos/servico";
import { mensagemDeAcesso, mensagemDeSenha } from "../email/mensagens";
import { validarIndicador } from "../rede/servico";
import { nomeNaRedeSql } from "../../shared/nomes";

type Banco = Kysely<BancoDeDados>;

const PERFIS = ["admin", "usuario"] as const;
const idOuNulo = z
    .string()
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));

export const EsquemaContaManual = EsquemaDadosPessoais.extend({
    ...EsquemaConsentimentoDeclarado.shape,
    perfil: z.enum(PERFIS, { error: "Escolha o perfil da conta." }),
    indicadorId: idOuNulo,
});

const EsquemaAtualizacao = z
    .object({
        nome: EsquemaDadosPessoais.shape.nome.optional(),
        perfil: z.enum(PERFIS).optional(),
        indicadorId: idOuNulo.optional(),
        comissaoLiberada: z.boolean().optional(),
    })
    .refine((v) => v.nome !== undefined || v.perfil !== undefined || v.indicadorId !== undefined || v.comissaoLiberada !== undefined, "Nada para alterar.");

const HORAS_LINK_SENHA = 72;

/** Procura conta pelo CPF ou e-mail. Falha se os dois apontarem para pessoas diferentes. */
export const contaExistente = async (db: Banco, cpf: string, email: string) => {
    const porCpf = await db.selectFrom("usuarios").selectAll().where("cpf", "=", cpf).executeTakeFirst();
    const porEmail = await db.selectFrom("usuarios").selectAll().where("email", "=", email).executeTakeFirst();
    if (porCpf && porEmail && porCpf.id !== porEmail.id) throw conflito("dados_divergentes", "CPF e e-mail pertencem a contas diferentes.");
    if (porEmail && !porCpf && porEmail.cpf && porEmail.cpf !== cpf) throw conflito("email_em_uso", "Este e-mail já está em uso por outra conta.");
    return porCpf ?? porEmail ?? null;
};

/** Link para a pessoa criar a própria senha (o sistema ainda não envia e-mail: o admin repassa). */
export const gerarLinkSenha = async (ctx: Contexto, usuarioId: string, horas = HORAS_LINK_SENHA) => {
    const { token, hash } = novoToken();
    // só o link mais recente vale: os anteriores ainda não usados são invalidados
    await ctx.db.updateTable("tokens_senha").set({ usado_em: agoraIso() }).where("usuario_id", "=", usuarioId).where("usado_em", "is", null).execute();
    await ctx.db
        .insertInto("tokens_senha")
        .values({ id: novoId(), usuario_id: usuarioId, token_hash: hash, expira_em: daquiHoras(horas), usado_em: null, criado_em: agoraIso() })
        .execute();
    return `${ctx.config.APP_URL.replace(/\/$/, "")}/definir-senha?token=${token}`;
};

/**
 * Botão da chave › "Enviar por e-mail": gera um link novo de criar senha e o manda, pelo e-mail do sistema,
 * para o e-mail cadastrado na conta. O link novo invalida o anterior; ele volta para a tela, que mostra o atual.
 */
export const enviarLinkSenhaPorEmail = async (ctx: Contexto, ator: UsuarioSessao, contaId: string) => {
    if (!ctx.correio) throw conflito("email_desligado", "O envio de e-mail está desligado no servidor (falta configurar o SMTP). Copie o link ou envie pelo WhatsApp.");
    const conta = await ctx.db.selectFrom("usuarios").select(["id", "nome", "email", "status"]).where("id", "=", contaId).executeTakeFirst();
    if (!conta || conta.status !== "ativo") throw naoEncontrado("Conta não encontrada.");
    const link = await gerarLinkSenha(ctx, conta.id);
    try {
        await ctx.correio.enviar(mensagemDeSenha({ nome: conta.nome, email: conta.email, link }));
    } catch (e) {
        await auditar(ctx.db, { atorId: ator.id, acao: "acesso.email_falhou", alvoTipo: "usuario", alvoId: conta.id, detalhes: { erro: String((e as Error)?.message ?? e).slice(0, 200) } });
        throw new ErroApp(502, "email_falhou", "Não foi possível enviar o e-mail agora. Copie o link ou envie pelo WhatsApp.");
    }
    await auditar(ctx.db, { atorId: ator.id, acao: "acesso.link_senha_enviado", alvoTipo: "usuario", alvoId: conta.id, detalhes: { email: conta.email } });
    return { linkDefinirSenha: link, email: conta.email };
};

/**
 * Manda por e-mail o acesso de uma conta ainda sem senha: gera uma senha provisória de 8 caracteres,
 * grava o hash com "trocar_senha" ligado e envia. Se o e-mail falhar, a conta volta a ficar sem senha
 * (quem chama gera o link de criar senha). A senha nunca é gravada aberta, nem na auditoria.
 */
export const enviarAcessoPorEmail = async (ctx: Contexto, ator: UsuarioSessao, conta: { id: string; nome: string; email: string }): Promise<boolean> => {
    if (!ctx.correio) return false;
    const senha = gerarSenhaProvisoria();
    const agora = agoraIso();
    const r = await ctx.db
        .updateTable("usuarios")
        .set({ senha_hash: await gerarHashSenha(senha), trocar_senha: 1, atualizado_em: agora })
        .where("id", "=", conta.id)
        .where("senha_hash", "is", null) // nunca troca a senha de quem já tem uma
        .executeTakeFirst();
    if (!Number(r.numUpdatedRows)) return false;
    try {
        await ctx.correio.enviar(mensagemDeAcesso({ nome: conta.nome, email: conta.email, senha, appUrl: ctx.config.APP_URL }));
    } catch (e) {
        await ctx.db.updateTable("usuarios").set({ senha_hash: null, trocar_senha: 0, atualizado_em: agoraIso() }).where("id", "=", conta.id).execute();
        await auditar(ctx.db, { atorId: ator.id, acao: "acesso.email_falhou", alvoTipo: "usuario", alvoId: conta.id, detalhes: { erro: String((e as Error)?.message ?? e).slice(0, 200) } });
        return false;
    }
    await auditar(ctx.db, { atorId: ator.id, acao: "acesso.email_enviado", alvoTipo: "usuario", alvoId: conta.id, detalhes: { email: conta.email } });
    return true;
};

/** O administrador cria uma conta já ativa, com perfil e (opcionalmente) indicador. */
export const criarContaManual = async (ctx: Contexto, ator: UsuarioSessao, campos: Record<string, string>, arquivo: ArquivoRecebido | null) => {
    const { dados, documento } = validarFormularioComDocumento(() => validar(EsquemaContaManual, campos), arquivo);
    if (dados.perfil === "admin" && dados.indicadorId) throw erroValidacao({ indicadorId: "Administradores não entram na rede." });
    await validarIndicador(ctx.db, { contaId: null, perfil: dados.perfil, indicadorId: dados.indicadorId });
    if (await contaExistente(ctx.db, dados.cpf, dados.email)) throw conflito("conta_existente", "Já existe uma conta com este CPF ou e-mail.");

    const doc = await guardarDocumento(ctx, documento);
    const id = novoId();
    const agora = agoraIso();
    try {
        await ctx.db.transaction().execute(async (trx) => {
            await trx.insertInto("documentos").values(doc.registro).execute();
            await trx
                .insertInto("usuarios")
                .values({
                    id,
                    ...paraColunas(dados),
                    perfil: dados.perfil,
                    status: "ativo",
                    indicador_id: dados.indicadorId,
                    senha_hash: null,
                    documento_id: doc.id,
                    origem: "manual",
                    criado_em: agora,
                    atualizado_em: agora,
                    consentimento_versao: AVISO_PRIVACIDADE_VERSAO,
                    consentimento_em: agora,
                    consentimento_origem: "declarado_admin",
                })
                .execute();
            if (dados.perfil === "usuario") await garantirConvites(trx, id, ctx.config.CONVITE_DIAS);
            await auditar(trx, { atorId: ator.id, acao: "conta.criada_manualmente", alvoTipo: "usuario", alvoId: id, detalhes: { perfil: dados.perfil, indicadorId: dados.indicadorId } });
        });
    } catch (e) {
        await doc.desfazer();
        if (ehViolacaoUnica(e)) throw conflito("conta_existente", "Já existe uma conta com este CPF ou e-mail.");
        throw e;
    }
    // com e-mail ligado, a pessoa recebe login e senha provisória, como na aprovação; se falhar, o admin recebe o link
    const emailEnviado = await enviarAcessoPorEmail(ctx, ator, { id, nome: dados.nome, email: dados.email });
    if (emailEnviado) return { contaId: id, emailEnviado: true, emailFalhou: false, linkDefinirSenha: null };
    return { contaId: id, emailEnviado: false, emailFalhou: !!ctx.correio, linkDefinirSenha: await gerarLinkSenha(ctx, id) };
};

const EsquemaNovoAdministrador = z.object({
    nome: EsquemaDadosPessoais.shape.nome,
    email: EsquemaDadosPessoais.shape.email,
    senha: z.string({ error: "Defina a senha." }).min(10, "A senha precisa de ao menos 10 caracteres.").max(128, "Senha muito longa."),
});

/**
 * Administrador da equipe ELEV: só nome, e-mail e a senha que o administrador define.
 * Sem CPF, endereço nem documento: administradores não investem nem entram na rede.
 */
export const criarAdministrador = async (ctx: Contexto, ator: UsuarioSessao, corpo: unknown) => {
    const dados = validar(EsquemaNovoAdministrador, corpo);
    const existe = await ctx.db.selectFrom("usuarios").select("id").where("email", "=", dados.email).executeTakeFirst();
    if (existe) throw conflito("conta_existente", "Já existe uma conta com este e-mail.");
    const id = novoId();
    const agora = agoraIso();
    const senhaHash = await gerarHashSenha(dados.senha);
    try {
        await ctx.db.transaction().execute(async (trx) => {
            await trx
                .insertInto("usuarios")
                .values({
                    id,
                    nome: dados.nome,
                    cpf: null,
                    email: dados.email,
                    data_nascimento: null,
                    logradouro: null,
                    numero: null,
                    complemento: null,
                    bairro: null,
                    cidade: null,
                    uf: null,
                    cep: null,
                    perfil: "admin",
                    status: "ativo",
                    indicador_id: null,
                    senha_hash: senhaHash,
                    documento_id: null,
                    origem: "manual",
                    criado_em: agora,
                    atualizado_em: agora,
                })
                .execute();
            await auditar(trx, { atorId: ator.id, acao: "conta.administrador_criado", alvoTipo: "usuario", alvoId: id, detalhes: { perfil: "admin" } });
        });
    } catch (e) {
        if (ehViolacaoUnica(e)) throw conflito("conta_existente", "Já existe uma conta com este e-mail.");
        throw e;
    }
    return { contaId: id };
};

/** Muda nome, perfil, indicador e/ou a liberação da comissão, mantendo a rede consistente (sem ciclos, sem "órfãos"). */
export const atualizarConta = async (ctx: Contexto, ator: UsuarioSessao, contaId: string, corpo: unknown) => {
    const pedido = validar(EsquemaAtualizacao, corpo);
    const conta = await ctx.db.selectFrom("usuarios").selectAll().where("id", "=", contaId).executeTakeFirst();
    if (!conta) throw naoEncontrado("Conta não encontrada.");
    const nome = pedido.nome ?? conta.nome;
    const perfil: Perfil = pedido.perfil ?? conta.perfil;
    const indicadorId = pedido.indicadorId !== undefined ? pedido.indicadorId : conta.indicador_id;
    const comissaoLiberada = pedido.comissaoLiberada !== undefined ? Number(pedido.comissaoLiberada) : conta.comissao_liberada;

    if (conta.id === ator.id && perfil !== conta.perfil) throw erroValidacao({ perfil: "Você não pode mudar o próprio perfil." });
    if (perfil === "admin" && indicadorId) throw erroValidacao({ indicadorId: "Administradores não entram na rede." });
    if (perfil === "admin" && pedido.comissaoLiberada !== undefined) throw erroValidacao({ comissaoLiberada: "A comissão é liberada só para contas de investidor." });
    if (conta.perfil === "usuario" && perfil !== "usuario") {
        const abaixo = await ctx.db.selectFrom("usuarios").select("id").where("indicador_id", "=", conta.id).executeTakeFirst();
        if (abaixo) throw erroValidacao({ perfil: "Esta conta tem indicados na rede. Reatribua os indicados antes de mudar o perfil." });
    }
    await validarIndicador(ctx.db, { contaId: conta.id, perfil, indicadorId });

    await ctx.db.transaction().execute(async (trx) => {
        await trx
            .updateTable("usuarios")
            .set({ nome, perfil, indicador_id: indicadorId, comissao_liberada: comissaoLiberada, atualizado_em: agoraIso() })
            .where("id", "=", conta.id)
            .execute();
        if (perfil === "usuario") await garantirConvites(trx, conta.id, ctx.config.CONVITE_DIAS);
        await auditar(trx, {
            atorId: ator.id,
            acao: "conta.atualizada",
            alvoTipo: "usuario",
            alvoId: conta.id,
            detalhes: {
                de: { nome: conta.nome, perfil: conta.perfil, indicadorId: conta.indicador_id, comissaoLiberada: conta.comissao_liberada === 1 },
                para: { nome, perfil, indicadorId, comissaoLiberada: comissaoLiberada === 1 },
            },
        });
    });
};

/** Lista para a área administrativa (aqui o CPF aparece; na rede, não). */
export const listarContas = (db: Banco) =>
    db
        .selectFrom("usuarios as u")
        .leftJoin("usuarios as i", "i.id", "u.indicador_id")
        .select([
            "u.id",
            "u.nome",
            "u.email",
            "u.cpf",
            "u.perfil",
            "u.status",
            "u.origem",
            "u.indicador_id as indicadorId",
            nomeNaRedeSql("i").as("indicadorNome"),
            "u.comissao_liberada as comissaoLiberada",
            "u.documento_id as documentoId",
            "u.criado_em as criadoEm",
        ])
        .orderBy("u.criado_em", "desc")
        .execute();

/** Confere um link de definição de senha (sem consumir). */
export const tokenSenhaValido = async (db: Banco, token: string) => {
    const linha = await db
        .selectFrom("tokens_senha as t")
        .innerJoin("usuarios as u", "u.id", "t.usuario_id")
        .select(["t.id", "t.usuario_id", "u.nome", "u.email", "u.status"])
        .where("t.token_hash", "=", hashToken(token))
        .where("t.usado_em", "is", null)
        .where("t.expira_em", ">", agoraIso())
        .executeTakeFirst();
    if (!linha || linha.status !== "ativo") throw naoEncontrado("Este link não é válido ou já foi usado. Peça um novo ao administrador.");
    return linha;
};

/** Libera a comissão de todas as contas de investidor ativas que ainda estão com ela guardada. */
export const liberarComissaoDeTodas = async (ctx: Contexto, ator: UsuarioSessao) => {
    const r = await ctx.db
        .updateTable("usuarios")
        .set({ comissao_liberada: 1, atualizado_em: agoraIso() })
        .where("perfil", "=", "usuario")
        .where("status", "=", "ativo")
        .where("comissao_liberada", "=", 0)
        .executeTakeFirst();
    const liberadas = Number(r.numUpdatedRows);
    await auditar(ctx.db, { atorId: ator.id, acao: "comissao.liberada_todas", alvoTipo: "usuario", alvoId: ator.id, detalhes: { liberadas } });
    return { liberadas };
};
