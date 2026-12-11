/** Erro vindo da API, com o código estável e as mensagens por campo (para formulários). */
export class ErroApi extends Error {
    constructor(
        public readonly status: number,
        public readonly codigo: string,
        mensagem: string,
        public readonly campos: Record<string, string> = {},
    ) {
        super(mensagem);
    }
}

const BASE = "/api";

/**
 * Chamada à API do backend (cookie de sessão httpOnly vai junto automaticamente).
 * `corpo` pode ser objeto (JSON) ou FormData (formulário com arquivo).
 */
export const api = async <T>(metodo: "GET" | "POST" | "PATCH", caminho: string, corpo?: unknown): Promise<T> => {
    let resposta: Response;
    try {
        resposta = await fetch(BASE + caminho, {
            method: metodo,
            credentials: "same-origin",
            headers: corpo instanceof FormData || corpo === undefined ? undefined : { "Content-Type": "application/json" },
            body: corpo instanceof FormData ? corpo : corpo === undefined ? undefined : JSON.stringify(corpo),
        });
    } catch {
        throw new ErroApi(0, "sem_conexao", "Não foi possível falar com o servidor. Verifique se a API está rodando.");
    }
    const tipo = resposta.headers.get("content-type") ?? "";
    const dados = tipo.includes("json") ? await resposta.json() : null;
    if (!resposta.ok) {
        const e = dados?.erro;
        throw new ErroApi(resposta.status, e?.codigo ?? "erro", e?.mensagem ?? "Algo deu errado. Tente de novo.", e?.campos ?? {});
    }
    return dados as T;
};

/** Baixa um arquivo da API (PDF do contrato, por exemplo) com o nome que o servidor manda. */
export const baixarDaApi = async (caminho: string, nomePadrao: string) => {
    let resposta: Response;
    try {
        resposta = await fetch(BASE + caminho, { credentials: "same-origin" });
    } catch {
        throw new ErroApi(0, "sem_conexao", "Não foi possível falar com o servidor. Verifique se a API está rodando.");
    }
    if (!resposta.ok) {
        const e = (await resposta.json().catch(() => null))?.erro;
        throw new ErroApi(resposta.status, e?.codigo ?? "erro", e?.mensagem ?? "Não foi possível baixar o arquivo.");
    }
    const nome = /filename="([^"]+)"/.exec(resposta.headers.get("content-disposition") ?? "")?.[1] ?? nomePadrao;
    const url = URL.createObjectURL(await resposta.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = nome;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/** Centavos → "R$ 1.234,56" */
export const reais = (centavos: number) => (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
/** Pontos-base → "0,50%" */
export const pct = (bps: number) => `${(bps / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
/** "2026-08-31" → "31/08/2026" */
export const dataBr = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");
export const cpfFormatado = (cpf: string | null) => (cpf ? cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4") : "—");
