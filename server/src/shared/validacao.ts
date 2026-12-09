import type { z } from "zod";
import { erroValidacao } from "./erros";

/** Valida com zod e transforma os problemas em { campo: mensagem } para o formulário. */
export const validar = <T extends z.ZodType>(esquema: T, dados: unknown): z.infer<T> => {
    const r = esquema.safeParse(dados);
    if (r.success) return r.data;
    const campos: Record<string, string> = {};
    for (const i of r.error.issues) {
        const campo = i.path.join(".") || "_";
        campos[campo] ??= i.message;
    }
    throw erroValidacao(campos);
};
