import { createHash } from "node:crypto";
import type { Contexto } from "../../contexto";
import type { ArquivoRecebido, TipoDocumento } from "../../shared/arquivo";
import { auditar } from "../../shared/auditoria";
import { erroValidacao, naoEncontrado } from "../../shared/erros";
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

/** Leitura do documento: só administradores chegam aqui (a rota exige o perfil); cada acesso fica auditado. */
export const lerDocumento = async (ctx: Contexto, documentoId: string, atorId: string) => {
    const doc = await ctx.db.selectFrom("documentos").selectAll().where("id", "=", documentoId).executeTakeFirst();
    if (!doc) throw naoEncontrado("Documento não encontrado.");
    const conteudo = await ctx.armazenamento.ler(doc.chave_armazenamento);
    await auditar(ctx.db, { atorId, acao: "documento.visualizado", alvoTipo: "documento", alvoId: doc.id });
    return { doc, conteudo };
};
