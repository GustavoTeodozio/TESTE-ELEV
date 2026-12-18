import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect } from "@playwright/test";

/** Onde a API de teste grava os e-mails que "envia": um arquivo <endereço>.json por pessoa (server/src/scripts/e2e.ts). */
export const PASTA_EMAILS = join(tmpdir(), "elev-e2e-emails");

type Mensagem = { para: string; assunto: string; texto: string; html: string };

/** O último e-mail mandado para o endereço (espera chegar). */
export const emailPara = async (endereco: string): Promise<Mensagem> => {
    let m: Mensagem | null = null;
    await expect
        .poll(() => {
            try {
                m = JSON.parse(readFileSync(join(PASTA_EMAILS, `${endereco}.json`), "utf8")) as Mensagem;
                return true;
            } catch {
                return false;
            }
        }, { message: `e-mail para ${endereco}` })
        .toBe(true);
    return m!;
};

/** A senha provisória do e-mail de acesso. */
export const senhaDoEmail = (m: Mensagem) => /Senha provisória: (\S+)/.exec(m.texto)?.[1] ?? "";
