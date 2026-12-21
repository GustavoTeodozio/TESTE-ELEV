import { z } from "zod";
import type { Contexto, UsuarioSessao } from "../../contexto";
import type { TabelaPreferenciasNotificacao, TipoPedidoTitular } from "../../db/tipos";
import { auditar } from "../../shared/auditoria";
import { mascararCpf, soDigitos } from "../../shared/cpf";
import { conflito, ehViolacaoUnica, erroValidacao, naoEncontrado, proibido } from "../../shared/erros";
import { novoId } from "../../shared/ids";
import { consumirLimite, MINUTO } from "../../shared/limites";
import { conferirSenha, gerarHashSenha } from "../../shared/senha";
import { agoraIso, hojeIso } from "../../shared/tempo";
import { validar } from "../../shared/validacao";
import { UFS } from "../cadastros/dados-pessoais";
import { mascararChave, saldoParaSaque } from "../saques/servico";

/**
 * Configurações da conta (todos os perfis): perfil, senha, aparelhos conectados, chave Pix preferida,
 * notificações, cópia dos dados e pedidos LGPD (encerramento e revogação do consentimento).
 * Nome, CPF e data de nascimento vêm do documento do cadastro e não mudam por aqui.
 */

const NOTIFICACOES_PADRAO = {
    creditoRendimento: true,
    saquePago: true,
    vencimentoContrato: true,
    novoIndicado: true,
    novidades: false,
    porEmail: true,
    porWhatsapp: true,
};
type Notificacoes = typeof NOTIFICACOES_PADRAO;

const paraNotificacoes = (p: TabelaPreferenciasNotificacao | undefined): Notificacoes =>
    p
        ? {
              creditoRendimento: !!p.credito_rendimento,
              saquePago: !!p.saque_pago,
              vencimentoContrato: !!p.vencimento_contrato,
              novoIndicado: !!p.novo_indicado,
              novidades: !!p.novidades,
              porEmail: !!p.por_email,
              porWhatsapp: !!p.por_whatsapp,
          }
        : { ...NOTIFICACOES_PADRAO };

const contaCompleta = (ctx: Contexto, id: string) => ctx.db.selectFrom("usuarios").selectAll().where("id", "=", id).executeTakeFirstOrThrow();

/** Chaves Pix da própria conta (sempre em nome do titular) e a que o saque traz marcada. */
const pixDa = (u: { cpf: string | null; email: string; chave_pix_preferida: "cpf" | "email" | null }) => {
    const chaves = [...(u.cpf ? [{ tipo: "cpf" as const, mascara: mascararChave("cpf", u.cpf) }] : []), { tipo: "email" as const, mascara: mascararChave("email", u.email) }];
    const preferida = chaves.find((c) => c.tipo === u.chave_pix_preferida)?.tipo ?? chaves[0]!.tipo;
    return { chaves, preferida };
};

/** Tudo que a tela de Configurações mostra. */
export const minhaConta = async (ctx: Contexto, eu: UsuarioSessao, sessaoAtual: string | null) => {
    const u = await contaCompleta(ctx, eu.id);
    const prefs = await ctx.db.selectFrom("preferencias_notificacao").selectAll().where("usuario_id", "=", eu.id).executeTakeFirst();
    const sessoes = await ctx.db
        .selectFrom("sessoes")
        .select(["id", "aparelho", "criado_em", "ultimo_uso_em"])
        .where("usuario_id", "=", eu.id)
        .where("expira_em", ">", agoraIso())
        .orderBy("ultimo_uso_em", "desc")
        .execute();
    const pedidos = await ctx.db.selectFrom("pedidos_titular").select(["id", "tipo", "status", "criado_em"]).where("usuario_id", "=", eu.id).where("status", "=", "pendente").execute();
    return {
        perfil: {
            nome: u.nome,
            perfil: u.perfil,
            cpf: mascararCpf(u.cpf),
            dataNascimento: u.data_nascimento,
            email: u.email,
            celular: u.celular,
            cep: u.cep,
            logradouro: u.logradouro,
            numero: u.numero,
            complemento: u.complemento,
            bairro: u.bairro,
            cidade: u.cidade,
            uf: u.uf,
        },
        pix: pixDa(u),
        notificacoes: paraNotificacoes(prefs),
        aparelhos: sessoes
            .map((s) => ({ id: s.id, aparelho: s.aparelho ?? "Navegador", entrouEm: s.criado_em, ultimoUsoEm: s.ultimo_uso_em ?? s.criado_em, atual: s.id === sessaoAtual }))
            .sort((a, b) => Number(b.atual) - Number(a.atual)),
        pedidosPendentes: pedidos.map((p) => ({ id: p.id, tipo: p.tipo, criadoEm: p.criado_em })),
    };
};

const texto = (max: number, msg: string) => z.string({ error: msg }).trim().min(1, msg).max(max, "Texto muito longo.");
const EsquemaPerfil = z.object({
    email: z.string({ error: "Informe o e-mail." }).trim().toLowerCase().max(160, "E-mail muito longo.").email("E-mail inválido."),
    celular: z
        .string()
        .optional()
        .transform((v) => (v ? soDigitos(v) : null))
        .refine((v) => v === null || v.length === 10 || v.length === 11, "Celular com DDD: 10 ou 11 números."),
    cep: z
        .string({ error: "Informe o CEP." })
        .transform(soDigitos)
        .refine((v) => v.length === 8, "CEP inválido."),
    logradouro: texto(120, "Informe o endereço (rua, avenida…)."),
    numero: texto(20, "Informe o número."),
    complemento: z.string().trim().max(80, "Texto muito longo.").optional().transform((v) => v || null),
    bairro: texto(80, "Informe o bairro."),
    cidade: texto(80, "Informe a cidade."),
    uf: z
        .string({ error: "Informe a UF." })
        .trim()
        .toUpperCase()
        .refine((v) => (UFS as readonly string[]).includes(v), "UF inválida."),
});

/** O administrador não precisa de endereço (o inicial nem tem): campos vazios ficam nulos. */
const vazioNulo = <T extends z.ZodTypeAny>(e: T) => z.preprocess((v) => (v === "" || v === undefined ? null : v), e.nullable());
const EsquemaPerfilAdmin = EsquemaPerfil.extend({
    cep: vazioNulo(EsquemaPerfil.shape.cep),
    logradouro: vazioNulo(EsquemaPerfil.shape.logradouro),
    numero: vazioNulo(EsquemaPerfil.shape.numero),
    bairro: vazioNulo(EsquemaPerfil.shape.bairro),
    cidade: vazioNulo(EsquemaPerfil.shape.cidade),
    uf: vazioNulo(EsquemaPerfil.shape.uf),
});

/** Salva os dados que a pessoa pode mudar (e-mail, celular e endereço). */
export const salvarPerfil = async (ctx: Contexto, eu: UsuarioSessao, corpo: unknown) => {
    const d = eu.perfil === "admin" ? validar(EsquemaPerfilAdmin, corpo) : validar(EsquemaPerfil, corpo);
    const antes = await contaCompleta(ctx, eu.id);
    if (d.email !== antes.email) {
        const outro = await ctx.db.selectFrom("usuarios").select("id").where("email", "=", d.email).where("id", "!=", eu.id).executeTakeFirst();
        if (outro) throw erroValidacao({ email: "Este e-mail já está em outra conta." });
    }
    try {
        await ctx.db
            .updateTable("usuarios")
            .set({ ...d, atualizado_em: agoraIso() })
            .where("id", "=", eu.id)
            .execute();
    } catch (e) {
        if (ehViolacaoUnica(e)) throw erroValidacao({ email: "Este e-mail já está em outra conta." });
        throw e;
    }
    const mudou = (Object.keys(d) as (keyof typeof d)[]).filter((k) => d[k] !== antes[k]);
    await auditar(ctx.db, { atorId: eu.id, acao: "conta.perfil_alterado", alvoTipo: "usuario", alvoId: eu.id, detalhes: { campos: mudou } });
    return minhaConta(ctx, { ...eu, email: d.email }, null).then((c) => c.perfil);
};

const EsquemaTrocaSenha = z.object({
    senhaAtual: z.string({ error: "Informe a senha atual." }).min(1, "Informe a senha atual.").max(200),
    novaSenha: z
        .string({ error: "Informe a nova senha." })
        .min(8, "A senha precisa de ao menos 8 caracteres.")
        .max(128, "Senha muito longa.")
        .refine((s) => /\p{L}/u.test(s) && /\d/.test(s), "A senha precisa ter ao menos uma letra e um número."),
});

/** Confere a senha atual (com freio contra tentativa e erro). */
const exigirSenhaAtual = async (ctx: Contexto, eu: UsuarioSessao, senha: string, campo: string) => {
    await consumirLimite(ctx.db, `senha-atual:${eu.id}`, 8, 15 * MINUTO, "Muitas tentativas com a senha errada. Aguarde alguns minutos.");
    const u = await ctx.db.selectFrom("usuarios").select("senha_hash").where("id", "=", eu.id).executeTakeFirstOrThrow();
    if (!(await conferirSenha(senha, u.senha_hash))) throw erroValidacao({ [campo]: "Senha atual incorreta." });
};

/** Troca a senha; os outros aparelhos saem, este continua conectado. */
export const trocarSenha = async (ctx: Contexto, eu: UsuarioSessao, sessaoAtual: string | null, corpo: unknown) => {
    const { senhaAtual, novaSenha } = validar(EsquemaTrocaSenha, corpo);
    await exigirSenhaAtual(ctx, eu, senhaAtual, "senhaAtual");
    if (novaSenha.trim().toLowerCase() === eu.email.toLowerCase()) throw erroValidacao({ novaSenha: "A senha não pode ser igual ao e-mail." });
    if (novaSenha === senhaAtual) throw erroValidacao({ novaSenha: "A nova senha precisa ser diferente da atual." });
    const hash = await gerarHashSenha(novaSenha);
    const saiu = await ctx.db.transaction().execute(async (trx) => {
        await trx.updateTable("usuarios").set({ senha_hash: hash, trocar_senha: 0, atualizado_em: agoraIso() }).where("id", "=", eu.id).execute();
        let q = trx.deleteFrom("sessoes").where("usuario_id", "=", eu.id);
        if (sessaoAtual) q = q.where("id", "!=", sessaoAtual);
        const r = await q.executeTakeFirst();
        await auditar(trx, { atorId: eu.id, acao: "conta.senha_trocada", alvoTipo: "usuario", alvoId: eu.id });
        return Number(r.numDeletedRows);
    });
    return { ok: true, aparelhosDesconectados: saiu };
};

/** Encerra a sessão de outro aparelho da própria conta. */
export const desconectarAparelho = async (ctx: Contexto, eu: UsuarioSessao, sessaoAtual: string | null, id: string) => {
    if (id === sessaoAtual) throw erroValidacao({ aparelho: "Para sair deste aparelho, use “Sair”." });
    const r = await ctx.db.deleteFrom("sessoes").where("id", "=", id).where("usuario_id", "=", eu.id).executeTakeFirst();
    if (!Number(r.numDeletedRows)) throw naoEncontrado("Aparelho não encontrado.");
    await auditar(ctx.db, { atorId: eu.id, acao: "conta.aparelho_desconectado", alvoTipo: "sessao", alvoId: id });
    return { ok: true };
};

const EsquemaPix = z.object({
    chave: z.enum(["cpf", "email"], { error: "Escolha a chave." }),
    senha: z.string({ error: "Confirme com a sua senha." }).min(1, "Confirme com a sua senha.").max(200),
});

/** Troca a chave Pix que o saque traz marcada (sempre uma chave da própria conta; pede a senha). */
export const trocarChavePix = async (ctx: Contexto, eu: UsuarioSessao, corpo: unknown) => {
    const { chave, senha } = validar(EsquemaPix, corpo);
    const u = await contaCompleta(ctx, eu.id);
    if (!pixDa(u).chaves.some((c) => c.tipo === chave)) throw erroValidacao({ chave: "Essa chave não está disponível na sua conta." });
    await exigirSenhaAtual(ctx, eu, senha, "senha");
    await ctx.db.updateTable("usuarios").set({ chave_pix_preferida: chave, atualizado_em: agoraIso() }).where("id", "=", eu.id).execute();
    await auditar(ctx.db, { atorId: eu.id, acao: "conta.chave_pix_trocada", alvoTipo: "usuario", alvoId: eu.id, detalhes: { chave } });
    return pixDa({ ...u, chave_pix_preferida: chave });
};

const EsquemaNotificacoes = z.object(Object.fromEntries(Object.keys(NOTIFICACOES_PADRAO).map((k) => [k, z.boolean({ error: "Valor inválido." })])) as Record<keyof Notificacoes, z.ZodBoolean>);

export const salvarNotificacoes = async (ctx: Contexto, eu: UsuarioSessao, corpo: unknown) => {
    const n = validar(EsquemaNotificacoes, corpo);
    const linha: TabelaPreferenciasNotificacao = {
        usuario_id: eu.id,
        credito_rendimento: +n.creditoRendimento,
        saque_pago: +n.saquePago,
        vencimento_contrato: +n.vencimentoContrato,
        novo_indicado: +n.novoIndicado,
        novidades: +n.novidades,
        por_email: +n.porEmail,
        por_whatsapp: +n.porWhatsapp,
        atualizado_em: agoraIso(),
    };
    const { usuario_id: _, ...resto } = linha;
    await ctx.db
        .insertInto("preferencias_notificacao")
        .values(linha)
        .onConflict((oc) => oc.column("usuario_id").doUpdateSet(resto))
        .execute();
    return paraNotificacoes(linha);
};

/** Cópia dos dados da pessoa (LGPD, art. 18): cadastro, contratos, saques, aparelhos e consentimento. */
export const meusDados = async (ctx: Contexto, eu: UsuarioSessao) => {
    const u = await contaCompleta(ctx, eu.id);
    const aportes = await ctx.db
        .selectFrom("aportes_simulados")
        .select(["id", "principal_centavos", "data_aporte", "vencimento", "prazo_meses"])
        .where("investidor_id", "=", eu.id)
        .orderBy("data_aporte")
        .execute();
    const saques = await ctx.db.selectFrom("saques").select(["id", "tipo", "valor_centavos", "chave_pix_tipo", "status", "criado_em", "pago_em"]).where("usuario_id", "=", eu.id).execute();
    const sessoes = await ctx.db.selectFrom("sessoes").select(["aparelho", "criado_em", "ultimo_uso_em"]).where("usuario_id", "=", eu.id).execute();
    const prefs = await ctx.db.selectFrom("preferencias_notificacao").selectAll().where("usuario_id", "=", eu.id).executeTakeFirst();
    await auditar(ctx.db, { atorId: eu.id, acao: "conta.dados_baixados", alvoTipo: "usuario", alvoId: eu.id });
    return {
        geradoEm: agoraIso(),
        aviso: "Cópia dos seus dados na ELEV Invest.",
        cadastro: {
            nome: u.nome,
            cpf: u.cpf,
            email: u.email,
            celular: u.celular,
            dataNascimento: u.data_nascimento,
            endereco: { cep: u.cep, logradouro: u.logradouro, numero: u.numero, complemento: u.complemento, bairro: u.bairro, cidade: u.cidade, uf: u.uf },
            perfil: u.perfil,
            criadoEm: u.criado_em,
        },
        consentimento: { versao: u.consentimento_versao, em: u.consentimento_em, origem: u.consentimento_origem },
        aportes,
        saques,
        aparelhos: sessoes,
        notificacoes: paraNotificacoes(prefs),
    };
};

/** Pedido LGPD do titular: encerrar a conta ou revogar o consentimento. Fica pendente para o administrador. */
export const pedirAoTitular = async (ctx: Contexto, eu: UsuarioSessao, tipo: TipoPedidoTitular) => {
    if (eu.perfil === "admin") throw proibido("A conta de administrador não é encerrada por aqui.");
    const pendente = await ctx.db.selectFrom("pedidos_titular").select("id").where("usuario_id", "=", eu.id).where("tipo", "=", tipo).where("status", "=", "pendente").executeTakeFirst();
    if (pendente) throw conflito("pedido_ja_existe", tipo === "encerramento" ? "Você já pediu o encerramento. Aguarde o contato da ELEV." : "Você já pediu a revogação. Aguarde o contato da ELEV.");
    if (tipo === "encerramento" && eu.perfil === "usuario") {
        const ativos = await ctx.db
            .selectFrom("aportes_simulados")
            .select("id")
            .where("investidor_id", "=", eu.id)
            .where("vencimento", ">", hojeIso())
            .where("status", "<>", "nao_pago")
            .executeTakeFirst();
        if (ativos) throw conflito("contratos_ativos", "Você ainda tem contratos ativos. O encerramento só é possível depois do último vencimento.");
        const saldo = await saldoParaSaque(ctx.db, eu.id);
        if (saldo.disponivelCentavos > 0) throw conflito("saldo_a_receber", "Você ainda tem saldo a receber. Peça o saque antes de encerrar a conta.");
        const emAberto = await ctx.db.selectFrom("saques").select("id").where("usuario_id", "=", eu.id).where("status", "in", ["pendente", "aprovado"]).executeTakeFirst();
        if (emAberto) throw conflito("saque_em_aberto", "Você tem um saque em andamento. Aguarde o pagamento para encerrar a conta.");
    }
    const pedido = { id: novoId(), usuario_id: eu.id, tipo, status: "pendente" as const, criado_em: agoraIso(), concluido_em: null };
    await ctx.db.insertInto("pedidos_titular").values(pedido).execute();
    await auditar(ctx.db, { atorId: eu.id, acao: `conta.pedido_${tipo}`, alvoTipo: "pedido_titular", alvoId: pedido.id });
    return { id: pedido.id, tipo, criadoEm: pedido.criado_em };
};
