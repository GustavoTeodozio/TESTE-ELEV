import { ErroApp, erroValidacao } from "./erros";

export const TAMANHO_MAX_DOCUMENTO = 5 * 1024 * 1024; // 5 MB

export type TipoDocumento = { mime: string; extensao: string };

/**
 * Descobre o tipo pelo conteúdo (assinatura do arquivo), não pelo nome nem pelo
 * Content-Type enviado pelo navegador, que podem ser forjados.
 */
export const detectarTipoDocumento = (b: Buffer): TipoDocumento | null => {
    if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: "image/jpeg", extensao: "jpg" };
    if (b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: "image/png", extensao: "png" };
    if (b.length >= 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") return { mime: "image/webp", extensao: "webp" };
    if (b.length >= 5 && b.toString("ascii", 0, 5) === "%PDF-") return { mime: "application/pdf", extensao: "pdf" };
    return null;
};

export type ArquivoRecebido = { conteudo: Buffer; nomeOriginal: string };

export const exigirDocumento = (arquivo: ArquivoRecebido | null): ArquivoRecebido & TipoDocumento => {
    if (!arquivo || arquivo.conteudo.length === 0) throw erroValidacao({ documento: "Envie o documento de identificação com foto." });
    const tipo = detectarTipoDocumento(arquivo.conteudo);
    if (!tipo) throw erroValidacao({ documento: "Formato não aceito. Envie JPG, PNG, WEBP ou PDF." });
    return { ...arquivo, ...tipo };
};

/**
 * Valida os campos do formulário e o documento juntos, para devolver todos os erros de uma vez
 * (sem obrigar a pessoa a corrigir os campos primeiro e só então descobrir que falta o documento).
 */
export const validarFormularioComDocumento = <T>(validarCampos: () => T, arquivo: ArquivoRecebido | null): { dados: T; documento: ArquivoRecebido & TipoDocumento } => {
    let dados: T | undefined;
    let documento: (ArquivoRecebido & TipoDocumento) | undefined;
    const campos: Record<string, string> = {};
    for (const passo of [() => (dados = validarCampos()), () => (documento = exigirDocumento(arquivo))]) {
        try {
            passo();
        } catch (e) {
            if (!(e instanceof ErroApp) || e.status !== 422) throw e;
            Object.assign(campos, e.campos);
        }
    }
    if (Object.keys(campos).length) throw erroValidacao(campos);
    return { dados: dados as T, documento: documento! };
};
