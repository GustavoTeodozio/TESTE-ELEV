import { createHash } from "node:crypto";
import { type Kysely, sql } from "kysely";
import type { BancoDeDados } from "../db/tipos";
import { ErroApp } from "./erros";

type Banco = Kysely<BancoDeDados>;

/**
 * Limites de tentativas por janela de tempo, guardados no banco: valem para todas as instâncias da API
 * (no Supabase, idem). A chave é guardada como hash, para não deixar e-mail ou IP legíveis nessa tabela.
 */
const chaveSegura = (chave: string) => createHash("sha256").update(chave).digest("hex");

export const muitasTentativas = (mensagem = "Muitas tentativas. Aguarde um pouco e tente de novo.") => new ErroApp(429, "muitas_tentativas", mensagem);

/** Soma uma tentativa e devolve quantas já houve na janela atual (operação atômica: um único upsert). */
export const registrarTentativa = async (db: Banco, chave: string, janelaMs: number): Promise<number> => {
    const agora = new Date();
    const agoraIso = agora.toISOString();
    const fim = new Date(agora.getTime() + janelaMs).toISOString();
    const linha = await db
        .insertInto("limites_tentativas")
        .values({ chave: chaveSegura(chave), contagem: 1, janela_fim: fim })
        .onConflict((oc) =>
            oc.column("chave").doUpdateSet({
                contagem: sql<number>`case when limites_tentativas.janela_fim <= ${agoraIso} then 1 else limites_tentativas.contagem + 1 end`,
                janela_fim: sql<string>`case when limites_tentativas.janela_fim <= ${agoraIso} then ${fim} else limites_tentativas.janela_fim end`,
            }),
        )
        .returning("contagem")
        .executeTakeFirstOrThrow();
    // faxina ocasional das janelas vencidas
    if (Math.random() < 0.02) await db.deleteFrom("limites_tentativas").where("janela_fim", "<", agoraIso).execute();
    return linha.contagem;
};

/** Quantas tentativas há na janela atual (sem somar). */
export const tentativasNaJanela = async (db: Banco, chave: string): Promise<number> => {
    const linha = await db
        .selectFrom("limites_tentativas")
        .select("contagem")
        .where("chave", "=", chaveSegura(chave))
        .where("janela_fim", ">", new Date().toISOString())
        .executeTakeFirst();
    return linha?.contagem ?? 0;
};

export const zerarTentativas = (db: Banco, chave: string) => db.deleteFrom("limites_tentativas").where("chave", "=", chaveSegura(chave)).execute();

/** Soma a tentativa e recusa (429) quando passa do limite. */
export const consumirLimite = async (db: Banco, chave: string, maximo: number, janelaMs: number, mensagem?: string) => {
    if ((await registrarTentativa(db, chave, janelaMs)) > maximo) throw muitasTentativas(mensagem);
};

export const MINUTO = 60_000;
export const HORA = 60 * MINUTO;
export const DIA = 24 * HORA;
