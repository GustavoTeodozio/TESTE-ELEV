import { randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";

const N = 16384;
const R = 8;
const P = 1;
const TAMANHO = 64;

const derivar = (senha: string, sal: Buffer) =>
    new Promise<Buffer>((ok, falha) => scrypt(senha, sal, TAMANHO, { N, r: R, p: P }, (e, k) => (e ? falha(e) : ok(k))));

/** Hash com scrypt (nativo do Node). Formato: scrypt$N$r$p$sal$hash */
export const gerarHashSenha = async (senha: string) => {
    const sal = randomBytes(16);
    const hash = await derivar(senha, sal);
    return `scrypt$${N}$${R}$${P}$${sal.toString("base64")}$${hash.toString("base64")}`;
};

export const conferirSenha = async (senha: string, armazenado: string | null) => {
    // sem hash (conta sem senha definida) ainda gasta o mesmo tempo, para não revelar quais e-mails existem
    const partes = armazenado?.split("$");
    const sal = partes?.[4] ? Buffer.from(partes[4], "base64") : randomBytes(16);
    const esperado = partes?.[5] ? Buffer.from(partes[5], "base64") : randomBytes(TAMANHO);
    const obtido = await derivar(senha, sal);
    return !!armazenado && obtido.length === esperado.length && timingSafeEqual(obtido, esperado);
};

/** Sem letras e números que se confundem (0/O, 1/l/I) e sem símbolos: a pessoa digita copiando do e-mail. */
const LETRAS = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
const NUMEROS = "23456789";

/** Senha provisória de 8 caracteres, sorteada com `randomInt` (criptográfico), com ao menos 2 letras e 2 números. */
export const gerarSenhaProvisoria = (tamanho = 8) => {
    const todos = LETRAS + NUMEROS;
    const sorteia = (de: string) => de[randomInt(de.length)]!;
    const c = [sorteia(LETRAS), sorteia(LETRAS), sorteia(NUMEROS), sorteia(NUMEROS)];
    while (c.length < tamanho) c.push(sorteia(todos));
    for (let i = c.length - 1; i > 0; i--) {
        const j = randomInt(i + 1);
        [c[i], c[j]] = [c[j]!, c[i]!];
    }
    return c.join("");
};
