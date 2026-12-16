import type { VerificadorArquivos } from "./armazenamento/antivirus";
import type { Armazenamento } from "./armazenamento/armazenamento";
import type { Config } from "./config";
import type { Db } from "./db/conexao";
import type { Perfil } from "./db/tipos";
import type { GatewayPagamento } from "./modulos/pagamentos/gateway";

/**
 * Dependências que os módulos recebem (injetadas: os testes passam um banco em memória).
 * `pagamentos`: a empresa de pagamento escolhida, ou null quando o pagamento online está desligado (sem chave no .env).
 */
export type Contexto = { db: Db; armazenamento: Armazenamento; antivirus: VerificadorArquivos; config: Config; pagamentos?: GatewayPagamento | null };

/** Quem está fazendo a requisição (vem da sessão). */
export type UsuarioSessao = { id: string; nome: string; email: string; perfil: Perfil };
