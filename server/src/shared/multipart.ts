import type { FastifyRequest } from "fastify";
import type { ArquivoRecebido } from "./arquivo";
import { ErroApp } from "./erros";

/** Lê um formulário multipart: campos de texto + o arquivo "documento" (em memória, até o limite configurado). */
export const lerFormulario = async (req: FastifyRequest): Promise<{ campos: Record<string, string>; arquivo: ArquivoRecebido | null }> => {
    if (!req.isMultipart()) throw new ErroApp(415, "formato_invalido", "Envie o formulário como multipart/form-data.");
    const campos: Record<string, string> = {};
    let arquivo: ArquivoRecebido | null = null;
    for await (const parte of req.parts()) {
        if (parte.type === "file") {
            if (parte.fieldname === "documento" && !arquivo) {
                arquivo = { conteudo: await parte.toBuffer(), nomeOriginal: parte.filename.slice(0, 200) || "documento" };
            } else {
                parte.file.resume(); // descarta arquivos extras
            }
        } else if (typeof parte.value === "string") {
            campos[parte.fieldname] = parte.value;
        }
    }
    return { campos, arquivo };
};
