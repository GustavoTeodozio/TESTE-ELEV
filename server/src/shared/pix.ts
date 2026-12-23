import { cpfValido, soDigitos } from "./cpf";

/** Tipos de chave Pix que a pessoa pode cadastrar para receber os saques. */
export const TIPOS_CHAVE_PIX = ["cpf", "cnpj", "email", "celular", "aleatoria"] as const;
export type TipoChavePix = (typeof TIPOS_CHAVE_PIX)[number];

export const NOME_TIPO_CHAVE: Record<TipoChavePix, string> = { cpf: "CPF", cnpj: "CNPJ", email: "e-mail", celular: "celular", aleatoria: "chave aleatória" };

const cnpjValido = (v: string) => {
    const c = soDigitos(v);
    if (c.length !== 14 || /^(\d)\1{13}$/.test(c)) return false;
    const digito = (base: string) => {
        const pesos = base.length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
        const resto = [...base].reduce((s, d, i) => s + Number(d) * pesos[i]!, 0) % 11;
        return resto < 2 ? 0 : 11 - resto;
    };
    return digito(c.slice(0, 12)) === Number(c[12]) && digito(c.slice(0, 13)) === Number(c[13]);
};

/**
 * Confere o formato da chave e a devolve no padrão guardado:
 * CPF e CNPJ só com dígitos; e-mail em minúsculas; celular como +55 + DDD + número; chave aleatória em minúsculas.
 * Chave inválida: { erro } com a mensagem para a tela.
 */
export const normalizarChavePix = (tipo: TipoChavePix, valor: string): { chave: string } | { erro: string } => {
    const v = valor.trim();
    switch (tipo) {
        case "cpf":
            return cpfValido(v) ? { chave: soDigitos(v) } : { erro: "CPF inválido. Confira os números." };
        case "cnpj":
            return cnpjValido(v) ? { chave: soDigitos(v) } : { erro: "CNPJ inválido. Confira os números." };
        case "email": {
            const e = v.toLowerCase();
            return e.length <= 77 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) ? { chave: e } : { erro: "E-mail inválido." };
        }
        case "celular": {
            let d = soDigitos(v);
            if (d.length === 13 && d.startsWith("55")) d = d.slice(2);
            return /^[1-9]{2}9\d{8}$/.test(d) ? { chave: `+55${d}` } : { erro: "Celular inválido. Use o DDD e o número, por exemplo (11) 98765-4321." };
        }
        case "aleatoria": {
            const a = v.toLowerCase();
            return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(a) ? { chave: a } : { erro: "Chave aleatória inválida. Ela tem 32 letras e números, separados por hífens." };
        }
    }
};

/** Chave escrita do jeito que se lê (para o admin pagar): 123.456.789-09, (11) 98765-4321… */
export const formatarChavePix = (tipo: string, chave: string) => {
    if (tipo === "cpf") return chave.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
    if (tipo === "cnpj") return chave.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
    if (tipo === "celular") return chave.replace(/^\+55(\d{2})(\d{5})(\d{4})$/, "($1) $2-$3");
    return chave;
};

/** Chave com o meio escondido (para a própria pessoa e listas): ***.456.789-**, ma***@email.com, (11) *****-4321. */
export const mascararChavePix = (tipo: string, chave: string) => {
    if (tipo === "cpf") return chave.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "***.$2.$3-**");
    if (tipo === "cnpj") return chave.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.***.***/$4-**");
    if (tipo === "email") return chave.replace(/^(.{1,2})[^@]*(@.*)$/, "$1***$2");
    if (tipo === "celular") return chave.replace(/^\+55(\d{2})\d{5}(\d{4})$/, "($1) *****-$2");
    if (tipo === "aleatoria") return `${chave.slice(0, 8)}-****-****-****-${chave.slice(-4)}`;
    return chave;
};
