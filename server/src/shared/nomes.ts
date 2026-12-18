import { type RawBuilder, sql } from "kysely";

/**
 * Todos os administradores são a própria ELEV (decidido em 18/12/2026): onde um admin aparece na rede
 * (indicador, executivo, beneficiário), o nome mostrado é "ELEV", nunca o nome da conta.
 */
export const NOME_ELEV = "ELEV";

export const nomeNaRede = (perfil: string | null | undefined, nome: string) => (perfil === "admin" ? NOME_ELEV : nome);

/** O mesmo em SQL, para a conta de apelido `alias` num join (ex.: "i" → case when i.perfil = 'admin' ...). */
export const nomeNaRedeSql = (alias: string): RawBuilder<string> =>
    sql<string>`case when ${sql.ref(`${alias}.perfil`)} = 'admin' then ${NOME_ELEV} else ${sql.ref(`${alias}.nome`)} end`;
