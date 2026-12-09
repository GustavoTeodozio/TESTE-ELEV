import { z } from "zod";
import type { ColunasDadosPessoais } from "../../db/tipos";
import { cpfValido, soDigitos } from "../../shared/cpf";
import { dataValida, hojeIso } from "../../shared/tempo";

export const UFS = ["AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO"] as const;

const obrigatorio = (msg: string, max = 120) => z.string({ error: msg }).trim().min(1, msg).max(max, "Texto muito longo.");

/**
 * Regras do cadastro, validadas no servidor (o frontend repete só para dar retorno rápido).
 * Usadas tanto no formulário de convite quanto na criação manual pelo administrador.
 */
export const EsquemaDadosPessoais = z.object({
    nome: obrigatorio("Informe o nome completo.").refine((v) => v.split(/\s+/).length >= 2, "Informe nome e sobrenome."),
    cpf: z
        .string({ error: "Informe o CPF." })
        .transform(soDigitos)
        .refine((v) => v.length > 0, "Informe o CPF.")
        .refine(cpfValido, "CPF inválido."),
    email: z.string({ error: "Informe o e-mail." }).trim().toLowerCase().max(160, "E-mail muito longo.").email("E-mail inválido."),
    dataNascimento: z
        .string({ error: "Informe a data de nascimento." })
        .regex(/^\d{4}-\d{2}-\d{2}$/, "Use o formato AAAA-MM-DD.")
        .refine((v) => dataValida(v) && v >= "1900-01-01" && v <= hojeIso(), "Data de nascimento inválida."),
    logradouro: obrigatorio("Informe o endereço (rua, avenida…)."),
    numero: obrigatorio("Informe o número.", 20),
    complemento: z.string().trim().max(80, "Texto muito longo.").optional().transform((v) => v || null),
    bairro: obrigatorio("Informe o bairro.", 80),
    cidade: obrigatorio("Informe a cidade.", 80),
    uf: z
        .string({ error: "Informe a UF." })
        .trim()
        .toUpperCase()
        .refine((v): v is (typeof UFS)[number] => (UFS as readonly string[]).includes(v), "UF inválida."),
    cep: z
        .string({ error: "Informe o CEP." })
        .transform(soDigitos)
        .refine((v) => v.length === 8, "CEP inválido."),
});

export type DadosPessoais = z.infer<typeof EsquemaDadosPessoais>;

export const paraColunas = (d: DadosPessoais): ColunasDadosPessoais => ({
    nome: d.nome,
    cpf: d.cpf,
    email: d.email,
    data_nascimento: d.dataNascimento,
    logradouro: d.logradouro,
    numero: d.numero,
    complemento: d.complemento,
    bairro: d.bairro,
    cidade: d.cidade,
    uf: d.uf,
    cep: d.cep,
});

/**
 * Versão do aviso de privacidade (texto em src/paginas/Privacidade.tsx no frontend).
 * Mudou o texto? Mude a versão: cada consentimento guarda a versão que a pessoa aceitou.
 */
export const AVISO_PRIVACIDADE_VERSAO = "2026-12-09";

const marcado = (msg: string) => z.literal("true", { error: msg });

/** Consentimento do titular no formulário público. */
export const EsquemaConsentimentoTitular = z.object({
    aceitePrivacidade: marcado("Para enviar, leia e aceite o aviso de privacidade."),
});

/** Na criação manual, o administrador declara que o titular autorizou (e responde por isso). */
export const EsquemaConsentimentoDeclarado = z.object({
    consentimentoDeclarado: marcado("Confirme que o titular autorizou o tratamento dos dados e do documento."),
});

