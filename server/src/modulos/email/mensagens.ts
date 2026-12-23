import type { Mensagem } from "./correio";

const html = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** E-mail da conta aprovada: o endereço de entrada, o e-mail e a senha provisória (trocada no primeiro acesso). */
export const mensagemDeAcesso = (a: { nome: string; email: string; senha: string; appUrl: string }): Mensagem => {
    const primeiro = a.nome.trim().split(/\s+/)[0] ?? a.nome;
    const entrar = `${a.appUrl.replace(/\/$/, "")}/login`;
    const texto = [
        `Olá, ${primeiro}!`,
        "",
        "Seu cadastro na ELEV Invest foi aprovado. Estes são os seus dados de acesso:",
        "",
        `Endereço: ${entrar}`,
        `E-mail: ${a.email}`,
        `Senha provisória: ${a.senha}`,
        "",
        "No primeiro acesso, o sistema vai pedir que você crie uma senha nova, só sua.",
        "Não compartilhe esta senha com ninguém. A ELEV nunca pede a sua senha por telefone ou mensagem.",
        "",
        "Se você não fez este cadastro, responda este e-mail.",
        "",
        "ELEV Invest",
    ].join("\n");
    const corpo = `<!DOCTYPE html>
<html lang="pt-BR"><body style="margin:0;padding:24px;background:#f4f4f1;font-family:Arial,Helvetica,sans-serif;color:#1d1d1b">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:12px">
<tr><td style="padding:28px 28px 8px"><p style="margin:0;font-size:20px;font-weight:bold;letter-spacing:2px">ELEV INVEST</p></td></tr>
<tr><td style="padding:8px 28px 28px;font-size:15px;line-height:1.5">
<p>Olá, ${html(primeiro)}!</p>
<p>Seu cadastro na ELEV Invest foi aprovado. Estes são os seus dados de acesso:</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:16px 0;padding:16px;background:#f4f4f1;border-radius:8px;width:100%">
<tr><td style="padding:4px 0;color:#5c5c57">E-mail</td><td style="padding:4px 0;font-weight:bold">${html(a.email)}</td></tr>
<tr><td style="padding:4px 0;color:#5c5c57">Senha provisória</td><td style="padding:4px 0;font-weight:bold;font-family:Consolas,monospace;font-size:17px;letter-spacing:1px">${html(a.senha)}</td></tr>
</table>
<p style="margin:24px 0"><a href="${html(entrar)}" style="display:inline-block;padding:12px 28px;background:#14ff00;color:#0a0a0a;border-radius:999px;font-weight:bold;text-decoration:none">Entrar na ELEV Invest</a></p>
<p>No primeiro acesso, o sistema vai pedir que você crie uma senha nova, só sua.</p>
<p style="color:#5c5c57;font-size:13px">Não compartilhe esta senha com ninguém. A ELEV nunca pede a sua senha por telefone ou mensagem. Se você não fez este cadastro, responda este e-mail.</p>
</td></tr></table></body></html>`;
    return { para: a.email, assunto: "Seu acesso à ELEV Invest", texto, html: corpo };
};

/** E-mail em massa do admin: a conta está aprovada; o link cria ou redefine a senha (vale 72 h, uso único). */
export const mensagemDeSenha = (a: { nome: string; email: string; link: string }): Mensagem => {
    const primeiro = a.nome.trim().split(/\s+/)[0] ?? a.nome;
    const texto = [
        `Olá, ${primeiro}!`,
        "",
        "Sua conta na ELEV Invest está aprovada. Para entrar, crie ou redefina a sua senha neste link:",
        "",
        a.link,
        "",
        "O link vale por 72 horas e só pode ser usado uma vez. Depois, entre com o seu e-mail e a senha nova.",
        "Não compartilhe este link. A ELEV nunca pede a sua senha por telefone ou mensagem.",
        "",
        "ELEV Invest",
    ].join("\n");
    const corpo = `<!DOCTYPE html>
<html lang="pt-BR"><body style="margin:0;padding:24px;background:#f4f4f1;font-family:Arial,Helvetica,sans-serif;color:#1d1d1b">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:12px">
<tr><td style="padding:28px 28px 8px"><p style="margin:0;font-size:20px;font-weight:bold;letter-spacing:2px">ELEV INVEST</p></td></tr>
<tr><td style="padding:8px 28px 28px;font-size:15px;line-height:1.5">
<p>Olá, ${html(primeiro)}!</p>
<p>Sua conta na ELEV Invest está aprovada. Para entrar, crie ou redefina a sua senha:</p>
<p style="margin:24px 0"><a href="${html(a.link)}" style="display:inline-block;padding:12px 28px;background:#14ff00;color:#0a0a0a;border-radius:999px;font-weight:bold;text-decoration:none">Criar minha senha</a></p>
<p>O link vale por 72 horas e só pode ser usado uma vez. Depois, entre com o seu e-mail (${html(a.email)}) e a senha nova.</p>
<p style="color:#5c5c57;font-size:13px">Não compartilhe este link. A ELEV nunca pede a sua senha por telefone ou mensagem.</p>
</td></tr></table></body></html>`;
    return { para: a.email, assunto: "Crie sua senha na ELEV Invest", texto, html: corpo };
};

/** "Esqueci minha senha" na tela de entrada: link para criar uma senha nova (vale 1 hora, uso único). */
export const mensagemDeRecuperacao = (a: { nome: string; email: string; link: string }): Mensagem => {
    const primeiro = a.nome.trim().split(/\s+/)[0] ?? a.nome;
    const texto = [
        `Olá, ${primeiro}!`,
        "",
        "Recebemos um pedido para criar uma senha nova na sua conta da ELEV Invest. Para continuar, abra este link:",
        "",
        a.link,
        "",
        "O link vale por 1 hora e só pode ser usado uma vez. Depois, entre com o seu e-mail e a senha nova.",
        "Se não foi você que pediu, ignore este e-mail: a sua senha atual continua valendo.",
        "A ELEV nunca pede a sua senha por telefone ou mensagem.",
        "",
        "ELEV Invest",
    ].join("\n");
    const corpo = `<!DOCTYPE html>
<html lang="pt-BR"><body style="margin:0;padding:24px;background:#f4f4f1;font-family:Arial,Helvetica,sans-serif;color:#1d1d1b">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:12px">
<tr><td style="padding:28px 28px 8px"><p style="margin:0;font-size:20px;font-weight:bold;letter-spacing:2px">ELEV INVEST</p></td></tr>
<tr><td style="padding:8px 28px 28px;font-size:15px;line-height:1.5">
<p>Olá, ${html(primeiro)}!</p>
<p>Recebemos um pedido para criar uma senha nova na sua conta da ELEV Invest.</p>
<p style="margin:24px 0"><a href="${html(a.link)}" style="display:inline-block;padding:12px 28px;background:#14ff00;color:#0a0a0a;border-radius:999px;font-weight:bold;text-decoration:none">Criar senha nova</a></p>
<p>O link vale por 1 hora e só pode ser usado uma vez. Depois, entre com o seu e-mail (${html(a.email)}) e a senha nova.</p>
<p style="color:#5c5c57;font-size:13px">Se não foi você que pediu, ignore este e-mail: a sua senha atual continua valendo. A ELEV nunca pede a sua senha por telefone ou mensagem.</p>
</td></tr></table></body></html>`;
    return { para: a.email, assunto: "Crie uma senha nova na ELEV Invest", texto, html: corpo };
};

/** Pedido do admin: o arquivo do documento com foto se perdeu; a pessoa entra e anexa de novo. */
export const mensagemDePedidoDocumento = (a: { nome: string; email: string; appUrl: string }): Mensagem => {
    const primeiro = a.nome.trim().split(/\s+/)[0] ?? a.nome;
    const entrar = `${a.appUrl.replace(/\/$/, "")}/login`;
    const texto = [
        `Olá, ${primeiro}!`,
        "",
        "Precisamos que você envie de novo o seu documento com foto (RG ou CNH) na ELEV Invest.",
        "",
        `Entre em ${entrar} com o seu e-mail e a sua senha. Logo no topo vai aparecer o aviso "Envie de novo seu documento com foto", com o botão para anexar.`,
        "",
        "Aceitamos foto (JPG, PNG ou WEBP) ou PDF, de até 5 MB. Sua conta continua funcionando normalmente.",
        "A ELEV nunca pede a sua senha por telefone ou mensagem.",
        "",
        "ELEV Invest",
    ].join("\n");
    const corpo = `<!DOCTYPE html>
<html lang="pt-BR"><body style="margin:0;padding:24px;background:#f4f4f1;font-family:Arial,Helvetica,sans-serif;color:#1d1d1b">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:12px">
<tr><td style="padding:28px 28px 8px"><p style="margin:0;font-size:20px;font-weight:bold;letter-spacing:2px">ELEV INVEST</p></td></tr>
<tr><td style="padding:8px 28px 28px;font-size:15px;line-height:1.5">
<p>Olá, ${html(primeiro)}!</p>
<p>Precisamos que você envie de novo o seu <strong>documento com foto</strong> (RG ou CNH).</p>
<p>Entre com o seu e-mail e a sua senha. Logo no topo vai aparecer o aviso <strong>“Envie de novo seu documento com foto”</strong>, com o botão para anexar.</p>
<p style="margin:24px 0"><a href="${html(entrar)}" style="display:inline-block;padding:12px 28px;background:#14ff00;color:#0a0a0a;border-radius:999px;font-weight:bold;text-decoration:none">Entrar e enviar o documento</a></p>
<p>Aceitamos foto (JPG, PNG ou WEBP) ou PDF, de até 5 MB. Sua conta continua funcionando normalmente.</p>
<p style="color:#5c5c57;font-size:13px">A ELEV nunca pede a sua senha por telefone ou mensagem.</p>
</td></tr></table></body></html>`;
    return { para: a.email, assunto: "Envie de novo seu documento com foto", texto, html: corpo };
};
