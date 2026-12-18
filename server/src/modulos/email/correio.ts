import nodemailer from "nodemailer";
import type { Config } from "../../config";

/** Uma mensagem pronta: texto simples (sempre) e a mesma mensagem em HTML. */
export type Mensagem = { para: string; assunto: string; texto: string; html: string };

/** Envio de e-mail. Nos testes automáticos, o Contexto recebe um correio falso que só guarda as mensagens. */
export type Correio = { enviar: (m: Mensagem) => Promise<void> };

/**
 * Correio pelo SMTP do .env (Titan, o e-mail da Hostinger: smtp.titan.email, porta 465 com TLS).
 * Sem SMTP_SENHA, o envio fica desligado (null): o admin repassa à mão o link de criar senha, como antes.
 */
export const montarCorreio = (config: Config): Correio | null => {
    if (!config.SMTP_SENHA) return null;
    const transporte = nodemailer.createTransport({
        host: config.SMTP_HOST,
        port: config.SMTP_PORTA,
        secure: config.SMTP_PORTA === 465, // 465: TLS direto; 587: STARTTLS
        auth: { user: config.SMTP_USUARIO, pass: config.SMTP_SENHA },
        connectionTimeout: 15_000,
        greetingTimeout: 15_000,
        socketTimeout: 20_000,
    });
    const de = { name: config.EMAIL_NOME, address: config.EMAIL_REMETENTE || config.SMTP_USUARIO };
    return {
        enviar: async (m) => {
            await transporte.sendMail({ from: de, to: m.para, subject: m.assunto, text: m.texto, html: m.html });
        },
    };
};

/** Linha do log de arranque. */
export const descreverCorreio = (config: Config, c: Correio | null) =>
    c
        ? `E-mail: ${config.SMTP_USUARIO} via ${config.SMTP_HOST}:${config.SMTP_PORTA}`
        : "E-mail desligado (sem SMTP_SENHA): o admin repassa o link de criar senha das contas aprovadas.";
