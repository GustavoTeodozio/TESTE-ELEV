import { z } from "zod";
import type { Contexto, UsuarioSessao } from "../../contexto";
import { auditar } from "../../shared/auditoria";
import { ErroApp, erroValidacao } from "../../shared/erros";
import { hashToken, novoId, novoToken } from "../../shared/ids";
import { MINUTO, muitasTentativas, registrarTentativa, tentativasNaJanela, zerarTentativas } from "../../shared/limites";
import { conferirSenha, gerarHashSenha } from "../../shared/senha";
import { agoraIso, daquiHoras } from "../../shared/tempo";
import { validar } from "../../shared/validacao";
import { tokenSenhaValido } from "../contas/servico";

export const COOKIE_SESSAO = "elev_sessao";

const EsquemaLogin = z.object({
    email: z.string({ error: "Informe o e-mail." }).trim().toLowerCase().min(1, "Informe o e-mail."),
    senha: z.string({ error: "Informe a senha." }).min(1, "Informe a senha.").max(200),
});
const EsquemaNovaSenha = z.object({
    token: z.string().min(10),
    senha: z
        .string({ error: "Informe a nova senha." })
        .min(8, "A senha precisa de ao menos 8 caracteres.")
        .max(128, "Senha muito longa.")
        .refine((s) => /\p{L}/u.test(s) && /\d/.test(s), "A senha precisa ter ao menos uma letra e um número."),
});

const JANELA_LOGIN = 15 * MINUTO;

const credencialInvalida = () => new ErroApp(401, "credenciais_invalidas", "E-mail ou senha incorretos.");

/** "Chrome · Windows" a partir do User-Agent (só para a lista de aparelhos conectados). */
export const descreverAparelho = (ua: string | undefined) => {
    if (!ua) return null;
    const navegador = /Edg\//.test(ua) ? "Edge" : /OPR\/|Opera/.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Navegador";
    const sistema = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS X|Macintosh/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : null;
    return sistema ? `${navegador} · ${sistema}` : navegador;
};

export const entrar = async (ctx: Contexto, corpo: unknown, ip: string, userAgent?: string) => {
    const { email, senha } = validar(EsquemaLogin, corpo);
    // freio contra tentativa e erro: por e-mail+IP (adivinhar uma senha) e por IP (testar muitas contas)
    const chaveConta = `login:${ip}|${email}`;
    const chaveIp = `login-ip:${ip}`;
    if (
        (await tentativasNaJanela(ctx.db, chaveConta)) >= ctx.config.LIMITE_LOGIN_FALHAS ||
        (await tentativasNaJanela(ctx.db, chaveIp)) >= ctx.config.LIMITE_LOGIN_FALHAS_IP
    ) {
        throw muitasTentativas("Muitas tentativas. Aguarde alguns minutos e tente de novo.");
    }

    const conta = await ctx.db.selectFrom("usuarios").select(["id", "nome", "email", "perfil", "status", "senha_hash", "trocar_senha"]).where("email", "=", email).executeTakeFirst();
    const ok = await conferirSenha(senha, conta?.senha_hash ?? null);
    if (!conta || !ok || conta.status !== "ativo") {
        await registrarTentativa(ctx.db, chaveConta, JANELA_LOGIN);
        await registrarTentativa(ctx.db, chaveIp, JANELA_LOGIN);
        throw credencialInvalida();
    }
    await zerarTentativas(ctx.db, chaveConta);

    const { token, hash } = novoToken();
    const expiraEm = daquiHoras(ctx.config.SESSAO_HORAS);
    const agora = agoraIso();
    await ctx.db
        .insertInto("sessoes")
        .values({ id: novoId(), usuario_id: conta.id, token_hash: hash, expira_em: expiraEm, criado_em: agora, aparelho: descreverAparelho(userAgent), ultimo_uso_em: agora })
        .execute();
    const usuario: UsuarioSessao = { id: conta.id, nome: conta.nome, email: conta.email, perfil: conta.perfil, trocarSenha: conta.trocar_senha === 1 };
    return { token, expiraEm, usuario };
};

export const sair = (ctx: Contexto, token: string) => ctx.db.deleteFrom("sessoes").where("token_hash", "=", hashToken(token)).execute();

/** Sessão do token (válida e com conta ativa): o usuário e o id da sessão, ou null. Anota o último uso (no máximo a cada 5 min). */
export const sessaoDoToken = async (ctx: Contexto, token: string): Promise<{ usuario: UsuarioSessao; sessaoId: string } | null> => {
    const agora = agoraIso();
    const linha = await ctx.db
        .selectFrom("sessoes as s")
        .innerJoin("usuarios as u", "u.id", "s.usuario_id")
        .select(["s.id as sessaoId", "s.ultimo_uso_em", "u.id", "u.nome", "u.email", "u.perfil", "u.status", "u.trocar_senha"])
        .where("s.token_hash", "=", hashToken(token))
        .where("s.expira_em", ">", agora)
        .executeTakeFirst();
    if (!linha || linha.status !== "ativo") return null;
    if (!linha.ultimo_uso_em || Date.parse(agora) - Date.parse(linha.ultimo_uso_em) > 5 * MINUTO) {
        await ctx.db.updateTable("sessoes").set({ ultimo_uso_em: agora }).where("id", "=", linha.sessaoId).execute();
    }
    return { usuario: { id: linha.id, nome: linha.nome, email: linha.email, perfil: linha.perfil, trocarSenha: linha.trocar_senha === 1 }, sessaoId: linha.sessaoId };
};

/** Usuário dono do token de sessão (válido e com conta ativa), ou null. */
export const usuarioDaSessao = async (ctx: Contexto, token: string): Promise<UsuarioSessao | null> => (await sessaoDoToken(ctx, token))?.usuario ?? null;

/** Define a senha a partir do link (uso único); encerra sessões antigas da conta. */
export const definirSenha = async (ctx: Contexto, corpo: unknown) => {
    const { token, senha } = validar(EsquemaNovaSenha, corpo);
    const alvo = await tokenSenhaValido(ctx.db, token);
    if (senha.trim().toLowerCase() === alvo.email.toLowerCase()) throw erroValidacao({ senha: "A senha não pode ser igual ao e-mail." });
    const hash = await gerarHashSenha(senha);
    const agora = agoraIso();
    await ctx.db.transaction().execute(async (trx) => {
        await trx.updateTable("usuarios").set({ senha_hash: hash, trocar_senha: 0, atualizado_em: agora }).where("id", "=", alvo.usuario_id).execute();
        await trx.updateTable("tokens_senha").set({ usado_em: agora }).where("usuario_id", "=", alvo.usuario_id).where("usado_em", "is", null).execute();
        await trx.deleteFrom("sessoes").where("usuario_id", "=", alvo.usuario_id).execute();
        await auditar(trx, { atorId: alvo.usuario_id, acao: "senha.definida", alvoTipo: "usuario", alvoId: alvo.usuario_id });
    });
    return { email: alvo.email };
};

/** Cria o primeiro administrador a partir do .env, se ainda não existir nenhum. */
export const garantirAdminInicial = async (ctx: Contexto) => {
    const { ADMIN_EMAIL, ADMIN_SENHA, ADMIN_NOME } = ctx.config;
    if (!ADMIN_EMAIL || !ADMIN_SENHA) return false;
    const existe = await ctx.db.selectFrom("usuarios").select("id").where("perfil", "=", "admin").executeTakeFirst();
    if (existe) return false;
    const agora = agoraIso();
    await ctx.db
        .insertInto("usuarios")
        .values({
            id: novoId(),
            nome: ADMIN_NOME,
            cpf: null,
            email: ADMIN_EMAIL.toLowerCase(),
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
            senha_hash: await gerarHashSenha(ADMIN_SENHA),
            documento_id: null,
            origem: "inicial",
            criado_em: agora,
            atualizado_em: agora,
        })
        .execute();
    return true;
};
