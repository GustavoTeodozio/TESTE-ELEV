import type { FastifyInstance } from "fastify";
import { COOKIE_SESSAO } from "../modulos/auth/servico";

/**
 * Cliente HTTP em processo (sem rede): chama a API exatamente como o navegador,
 * passando por rotas, guardas e validações. Usado pelos testes e pelo roteiro de demonstração.
 */
export class ClienteApi {
    constructor(
        private readonly app: FastifyInstance,
        private readonly sessao?: string,
        /** Cabeçalhos extras (ex.: Origin, X-Forwarded-For) e IP de origem simulado, em todas as chamadas. */
        private readonly extras: { cabecalhos?: Record<string, string>; ip?: string } = {},
    ) {}

    /** Mesmo cliente, simulando outra origem/IP. */
    com(extras: { cabecalhos?: Record<string, string>; ip?: string }) {
        return new ClienteApi(this.app, this.sessao, extras);
    }

    async chamar(metodo: "GET" | "POST" | "PATCH", url: string, corpo?: unknown) {
        const r = await this.app.inject({
            method: metodo,
            url,
            payload: corpo as object | undefined,
            headers: this.extras.cabecalhos,
            remoteAddress: this.extras.ip,
            cookies: this.sessao ? { [COOKIE_SESSAO]: this.sessao } : undefined,
        });
        return { status: r.statusCode, corpo: (r.headers["content-type"]?.includes("json") ? r.json() : r.rawPayload) as any, cabecalhos: r.headers };
    }

    get = (url: string) => this.chamar("GET", url);
    post = (url: string, corpo?: unknown) => this.chamar("POST", url, corpo ?? {});
    patch = (url: string, corpo: unknown) => this.chamar("PATCH", url, corpo);

    /** Envia formulário multipart com o arquivo "documento". */
    async formulario(url: string, campos: Record<string, string>, arquivo?: { nome: string; conteudo: Buffer; tipo: string }) {
        const limite = `----elev${Math.random().toString(16).slice(2)}`;
        const partes: Buffer[] = Object.entries(campos).map(([k, v]) => Buffer.from(`--${limite}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
        if (arquivo) {
            partes.push(Buffer.from(`--${limite}\r\nContent-Disposition: form-data; name="documento"; filename="${arquivo.nome}"\r\nContent-Type: ${arquivo.tipo}\r\n\r\n`), arquivo.conteudo, Buffer.from("\r\n"));
        }
        partes.push(Buffer.from(`--${limite}--\r\n`));
        const r = await this.app.inject({
            method: "POST",
            url,
            payload: Buffer.concat(partes),
            headers: { ...this.extras.cabecalhos, "content-type": `multipart/form-data; boundary=${limite}` },
            remoteAddress: this.extras.ip,
            cookies: this.sessao ? { [COOKIE_SESSAO]: this.sessao } : undefined,
        });
        return { status: r.statusCode, corpo: r.json() as any };
    }

    /** Faz login e devolve um cliente com a sessão. */
    async entrar(email: string, senha: string) {
        const r = await this.app.inject({ method: "POST", url: "/api/auth/login", payload: { email, senha }, headers: this.extras.cabecalhos, remoteAddress: this.extras.ip });
        const cookie = r.cookies.find((c) => c.name === COOKIE_SESSAO);
        if (r.statusCode !== 200 || !cookie) throw new Error(`Falha no login de ${email}: ${r.statusCode} ${r.body}`);
        return new ClienteApi(this.app, cookie.value, this.extras);
    }
}

/** Menor PNG válido (1×1), para simular o documento de identificação. */
export const PNG_TESTE = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
export const documentoTeste = (nome = "rg.png") => ({ nome, conteudo: PNG_TESTE, tipo: "image/png" });

/** Completa 9 dígitos com os dígitos verificadores (gera CPF válido para testes). */
export const gerarCpf = (base9: string) => {
    const dig = (b: string) => {
        const resto = ([...b].reduce((s, d, i) => s + Number(d) * (b.length + 1 - i), 0) * 10) % 11;
        return resto === 10 ? 0 : resto;
    };
    const d1 = dig(base9);
    return `${base9}${d1}${dig(base9 + d1)}`;
};

export const dadosPessoais = (nome: string, cpf: string, email: string): Record<string, string> => ({
    nome,
    cpf,
    email,
    dataNascimento: "1990-05-20",
    logradouro: "Rua das Palmeiras",
    numero: "100",
    complemento: "",
    bairro: "Centro",
    cidade: "Campinas",
    uf: "SP",
    cep: "13010-000",
    // consentimento: do titular (convite) e declarado pelo admin (criação manual); o campo que não se aplica é ignorado
    aceitePrivacidade: "true",
    consentimentoDeclarado: "true",
});

export const tokenDoLink = (link: string) => new URL(link).searchParams.get("token")!;
