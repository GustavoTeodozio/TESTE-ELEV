import type { Kysely } from "kysely";
import type { BancoDeDados } from "../db/tipos";
import { novoId } from "./ids";
import { agoraIso } from "./tempo";

/** Registra quem fez o quê (aprovações, recusas, acesso a documentos, mudanças de perfil). */
export const auditar = (
    db: Kysely<BancoDeDados>,
    a: { atorId: string | null; acao: string; alvoTipo: string; alvoId: string; detalhes?: Record<string, unknown> },
) =>
    db
        .insertInto("auditoria")
        .values({
            id: novoId(),
            ator_id: a.atorId,
            acao: a.acao,
            alvo_tipo: a.alvoTipo,
            alvo_id: a.alvoId,
            detalhes: a.detalhes ? JSON.stringify(a.detalhes) : null,
            criado_em: agoraIso(),
        })
        .execute();
