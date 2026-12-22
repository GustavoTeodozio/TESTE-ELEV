import { z } from "zod";

/**
 * Configuração lida do ambiente (.env). Tudo que muda entre máquinas ou entre
 * SQLite local e Supabase passa por aqui, nunca espalhado pelo código.
 */
const Esquema = z.object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().positive().default(3333),
    HOST: z.string().default("127.0.0.1"),
    DB_PATH: z.string().default("./data/elev.sqlite"),
    /** Postgres (Supabase). Definida: a API usa o Postgres e ignora DB_PATH. */
    DATABASE_URL: z.string().url("DATABASE_URL precisa ser uma URL postgresql://...").optional(),
    /** Certificado do servidor Postgres (PEM) para verificar o TLS. Opcional. */
    DATABASE_CA: z.string().optional(),
    /** Schema do Postgres onde ficam as tabelas (fora do "public" exposto pelo Supabase). */
    DB_SCHEMA: z.string().default("elev"),
    STORAGE_DIR: z.string().default("./storage/privado"),
    APP_URL: z.string().url().default("http://localhost:5173"),
    SESSAO_HORAS: z.coerce.number().positive().default(12),
    ADMIN_EMAIL: z.string().email().optional(),
    ADMIN_SENHA: z.string().min(10, "ADMIN_SENHA precisa de ao menos 10 caracteres").optional(),
    ADMIN_NOME: z.string().default("Administrador"),

    /**
     * Proxies confiáveis à frente da API (para ler o IP real do X-Forwarded-For).
     * "auto" (padrão): em produção confia só nos endereços de rede interna (o proxy do Easypanel e o nginx do frontend);
     * fora de produção, em nenhum. Com false atrás de proxy, todo mundo parece vir do mesmo IP e os limites de login
     * e de cadastro por IP passam a valer para todos juntos.
     */
    TRUST_PROXY: z
        .string()
        .default("auto")
        .transform((v) => (v === "true" ? true : v === "false" ? false : /^\d+$/.test(v) ? Number(v) : v)),
    /** Outras origens (além de APP_URL) que podem chamar a API pelo navegador, separadas por vírgula. */
    CORS_ORIGENS: z.string().default(""),

    /** Chave AES-256 (32 bytes em base64) que cifra os documentos. Obrigatória em produção. */
    DOCUMENTOS_CHAVE: z
        .string()
        .refine((v) => Buffer.from(v, "base64").length === 32, "DOCUMENTOS_CHAVE precisa ter 32 bytes em base64 (gere com: openssl rand -base64 32)")
        .optional(),
    /** Antivírus (clamd). Sem host: arquivos não passam por antivírus (aviso na inicialização). */
    CLAMAV_HOST: z.string().optional(),
    CLAMAV_PORT: z.coerce.number().int().positive().default(3310),

    /** Validade dos links de convite, em dias. */
    CONVITE_DIAS: z.coerce.number().int().positive().default(30),
    /** Validade do link geral da ELEV (do administrador), em dias. */
    CONVITE_GERAL_DIAS: z.coerce.number().int().positive().default(90),

    /** Empresa que recebe o pagamento do aporte (veja modulos/pagamentos/montar.ts). Sem a chave dela, só o admin confirma. */
    PAGAMENTO_PROVEDOR: z.enum(["infinitepay"]).default("infinitepay"),
    /** InfinitePay: o usuário da conta e a chave da API (gerada no painel da InfinitePay). */
    INFINITEPAY_HANDLE: z.string().default("elevinvest"),
    INFINITEPAY_CHAVE: z.string().optional(),
    /** Endereço público da API, para o webhook (HTTPS). Vazio: o mesmo de APP_URL (o /api vai para a API). */
    API_PUBLICA_URL: z.string().url().optional(),
    /** Validade de cada link de pagamento, em horas. Vencido, a pessoa pede outro ao clicar em "Pagar". */
    PAGAMENTO_LINK_HORAS: z.coerce.number().int().positive().max(24 * 30).default(24),

    /** E-mail (SMTP) para mandar o acesso das contas aprovadas. Sem SMTP_SENHA, o envio fica desligado e o admin repassa o link. */
    SMTP_HOST: z.string().default("smtp.titan.email"), // e-mail do domínio é o Titan (MX mx1.titan.email), revendido pela Hostinger
    SMTP_PORTA: z.coerce.number().int().positive().default(465),
    SMTP_USUARIO: z.string().default("contato@elev-invest.com"),
    SMTP_SENHA: z.string().optional(),
    /** Quem aparece como remetente. Vazio: o próprio SMTP_USUARIO. */
    EMAIL_REMETENTE: z.string().optional(),
    EMAIL_NOME: z.string().default("ELEV Invest"),
    /** Pausa entre um e-mail e outro no "Enviar acesso a todos" (3 s = 20 por minuto), para não estourar o limite do provedor. */
    EMAIL_INTERVALO_MS: z.coerce.number().int().min(0).default(3000),

    /** Limites de tentativas (guardados no banco, valem para todas as instâncias). */
    LIMITE_LOGIN_FALHAS: z.coerce.number().int().positive().default(8), // por e-mail + IP, em 15 min
    LIMITE_LOGIN_FALHAS_IP: z.coerce.number().int().positive().default(30), // por IP, em 15 min
    LIMITE_RECUPERAR_IP_HORA: z.coerce.number().int().positive().default(10), // "Esqueci minha senha" por IP
    LIMITE_RECUPERAR_EMAIL_HORA: z.coerce.number().int().positive().default(3), // "Esqueci minha senha" por e-mail
    LIMITE_CADASTRO_TENTATIVAS_IP_HORA: z.coerce.number().int().positive().default(30), // envios do formulário (com ou sem erro)
    LIMITE_CADASTROS_IP_DIA: z.coerce.number().int().positive().default(5), // cadastros gravados por IP
    LIMITE_CADASTROS_CONVITE_DIA: z.coerce.number().int().positive().default(30), // cadastros gravados por link de consultor
    LIMITE_CADASTROS_GERAL_DIA: z.coerce.number().int().positive().default(200), // cadastros gravados pelo link geral
});

export type Config = z.infer<typeof Esquema> & {
    cookieSeguro: boolean;
    /** APP_URL + CORS_ORIGENS, sem barra no fim. */
    origensPermitidas: string[];
};

export const carregarConfig = (env: Record<string, string | undefined> = process.env): Config => {
    // variáveis vazias no .env contam como "não definidas"
    const limpo = Object.fromEntries(Object.entries(env).filter(([, v]) => v !== undefined && v !== ""));
    const r = Esquema.safeParse(limpo);
    if (!r.success) {
        const msgs = r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("\n");
        throw new Error(`Configuração inválida:\n${msgs}`);
    }
    if (r.data.NODE_ENV === "production" && !r.data.DOCUMENTOS_CHAVE) {
        throw new Error("Configuração inválida:\nDOCUMENTOS_CHAVE é obrigatória em produção (gere com: openssl rand -base64 32)");
    }
    const origensPermitidas = [r.data.APP_URL, ...r.data.CORS_ORIGENS.split(",")].map((o) => o.trim().replace(/\/$/, "")).filter(Boolean);
    return { ...r.data, cookieSeguro: r.data.NODE_ENV === "production", origensPermitidas };
};
