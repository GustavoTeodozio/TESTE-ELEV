import { createHash } from "node:crypto";
import type { Contexto } from "../../contexto";
import type { ArquivoRecebido, TipoDocumento } from "../../shared/arquivo";
import { auditar } from "../../shared/auditoria";
import { ErroApp, erroValidacao, naoEncontrado } from "../../shared/erros";
import { novoId } from "../../shared/ids";
import { agoraIso } from "../../shared/tempo";

/**
 * Grava o arquivo no armazenamento privado e registra os metadados.
 * Devolve o id e uma função para desfazer (apagar o arquivo) se a transação seguinte falhar.
 */
export const guardarDocumento = async (ctx: Contexto, arquivo: ArquivoRecebido & TipoDocumento) => {
    const verificacao = await ctx.antivirus.verificar(arquivo.conteudo);
    if (!verificacao.limpo) {
        await auditar(ctx.db, { atorId: null, acao: "documento.bloqueado_antivirus", alvoTipo: "documento", alvoId: "-", detalhes: { ameaca: verificacao.ameaca } });
        throw erroValidacao({ documento: "O arquivo foi bloqueado pela verificação de segurança. Envie outra foto ou PDF do documento." });
    }
    const chave = await ctx.armazenamento.salvar(arquivo.conteudo, arquivo.extensao);
    const id = novoId();
    const registro = {
        id,
        chave_armazenamento: chave,
        nome_original: arquivo.nomeOriginal,
        tipo_mime: arquivo.mime,
        tamanho_bytes: arquivo.conteudo.length,
        sha256: createHash("sha256").update(arquivo.conteudo).digest("hex"),
        enviado_em: agoraIso(),
    };
    return { id, registro, desfazer: () => ctx.armazenamento.remover(chave) };
};

/**
 * Lê um arquivo guardado, com o motivo claro quando não dá:
 * - o arquivo sumiu do disco (ex.: a pasta do servidor não fica num volume e foi apagada numa atualização);
 * - o arquivo está lá, mas não abre com a chave atual (DOCUMENTOS_CHAVE trocada, ou arquivo danificado).
 */
export const lerArquivoGuardado = async (ctx: Contexto, chave: string) => {
    try {
        return await ctx.armazenamento.ler(chave);
    } catch (e) {
        if ((e as NodeJS.ErrnoException).code === "ENOENT") {
            console.error(`Arquivo guardado não encontrado no disco: ${chave}`);
            throw new ErroApp(404, "arquivo_ausente", "O arquivo não está mais guardado no servidor. Peça para enviar de novo.");
        }
        console.error(`Arquivo guardado não pôde ser lido: ${chave}`, e);
        throw new ErroApp(500, "arquivo_ilegivel", "O arquivo está guardado, mas não pôde ser aberto (a chave dos documentos pode ter mudado).");
    }
};

/** Leitura do documento: só administradores chegam aqui (a rota exige o perfil); cada acesso fica auditado. */
export const lerDocumento = async (ctx: Contexto, documentoId: string, atorId: string) => {
    const doc = await ctx.db.selectFrom("documentos").selectAll().where("id", "=", documentoId).executeTakeFirst();
    if (!doc) throw naoEncontrado("Documento não encontrado.");
    const conteudo = await lerArquivoGuardado(ctx, doc.chave_armazenamento);
    await auditar(ctx.db, { atorId, acao: "documento.visualizado", alvoTipo: "documento", alvoId: doc.id });
    return { doc, conteudo };
};
