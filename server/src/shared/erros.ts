/** Erro de regra de negócio com status HTTP e código estável (o frontend usa o código, não o texto). */
export class ErroApp extends Error {
    constructor(
        public readonly status: number,
        public readonly codigo: string,
        mensagem: string,
        public readonly campos?: Record<string, string>,
    ) {
        super(mensagem);
    }
}

export const erroValidacao = (campos: Record<string, string>, mensagem = "Confira os campos destacados.") =>
    new ErroApp(422, "validacao", mensagem, campos);
export const naoAutenticado = () => new ErroApp(401, "nao_autenticado", "Faça login para continuar.");
export const proibido = (mensagem = "Você não tem acesso a este recurso.") => new ErroApp(403, "proibido", mensagem);
export const naoEncontrado = (mensagem = "Não encontrado.") => new ErroApp(404, "nao_encontrado", mensagem);
export const conflito = (codigo: string, mensagem: string) => new ErroApp(409, codigo, mensagem);

/** Violação de unicidade no banco (SQLite ou Postgres/Supabase): duas requisições ao mesmo tempo, por exemplo. */
export const ehViolacaoUnica = (e: unknown) => {
    const codigo = (e as { code?: string })?.code;
    return codigo === "SQLITE_CONSTRAINT_UNIQUE" || codigo === "SQLITE_CONSTRAINT_PRIMARYKEY" || codigo === "23505";
};
