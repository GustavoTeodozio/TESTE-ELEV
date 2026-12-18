import { carregarConfig } from "../config";
import { montarCorreio } from "../modulos/email/correio";
import { mensagemDeAcesso } from "../modulos/email/mensagens";
import { gerarSenhaProvisoria } from "../shared/senha";

/**
 * Teste do envio de e-mail: manda um e-mail igual ao de acesso (com uma senha de exemplo, que não vale para nada)
 * para o endereço informado. Usa o SMTP do .env. Rodar: npx tsx src/scripts/testar-email.ts voce@exemplo.com
 */
try {
    process.loadEnvFile(".env");
} catch {
    // sem .env: usa as variáveis do ambiente
}
const para = process.argv[2];
if (!para || !para.includes("@")) {
    console.error("Informe o endereço: npx tsx src/scripts/testar-email.ts voce@exemplo.com");
    process.exit(1);
}
const config = carregarConfig();
const correio = montarCorreio(config);
if (!correio) {
    console.error("SMTP_SENHA está vazia no .env: o envio está desligado.");
    process.exit(1);
}
console.log(`Enviando por ${config.SMTP_HOST}:${config.SMTP_PORTA}, conta ${config.SMTP_USUARIO}, para ${para}…`);
const m = mensagemDeAcesso({ nome: "Teste de envio", email: para, senha: gerarSenhaProvisoria(), appUrl: config.APP_URL });
try {
    await correio.enviar({ ...m, assunto: `[Teste] ${m.assunto}` });
    console.log("Enviado. Confira a caixa de entrada (e o spam) de", para);
} catch (e) {
    console.error("Falhou:", (e as Error).message);
    process.exit(1);
}
