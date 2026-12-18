import type { VerificadorArquivos } from "./armazenamento/antivirus";
import type { Armazenamento } from "./armazenamento/armazenamento";
import type { Config } from "./config";
import type { Db } from "./db/conexao";
import type { Perfil } from "./db/tipos";
import type { Correio } from "./modulos/email/correio";
import type { GatewayPagamento } from "./modulos/pagamentos/gateway";

/**
 * Dependências que os módulos recebem (injetadas: os testes passam um banco em memória).
 * `pagamentos`: a empresa de pagamento escolhida, ou null quando o pagamento online está desligado (sem chave no .env).
 * `correio`: o envio de e-mail, ou null quando está desligado (sem SMTP_SENHA no .env).
 */
export type Contexto = { db: Db; armazenamento: Armazenamento; antivirus: VerificadorArquivos; config: Config; pagamentos?: GatewayPagamento | null; correio?: Correio | null };

/** Quem está fazendo a requisição (vem da sessão). `trocarSenha`: entrou com a senha do e-mail e ainda precisa trocá-la. */
export type UsuarioSessao = { id: string; nome: string; email: string; perfil: Perfil; trocarSenha?: boolean };
