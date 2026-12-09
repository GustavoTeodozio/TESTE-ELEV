import type { VerificadorArquivos } from "./armazenamento/antivirus";
import type { Armazenamento } from "./armazenamento/armazenamento";
import type { Config } from "./config";
import type { Db } from "./db/conexao";
import type { Perfil } from "./db/tipos";

/** Dependências que os módulos recebem (injetadas: os testes passam um banco em memória). */
export type Contexto = { db: Db; armazenamento: Armazenamento; antivirus: VerificadorArquivos; config: Config };

/** Quem está fazendo a requisição (vem da sessão). */
export type UsuarioSessao = { id: string; nome: string; email: string; perfil: Perfil };
