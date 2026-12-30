import { Migrator } from "kysely/migration";
import { describe, expect, it } from "vitest";
import { criarDb } from "../src/db/conexao";
import { migrarParaUltima } from "../src/db/migrar";
import * as m0001 from "../src/db/migracoes/0001_contas_e_sessoes";
import * as m0002 from "../src/db/migracoes/0002_convites_e_solicitacoes";
import * as m0003 from "../src/db/migracoes/0003_aportes_e_comissoes";
import * as m0004 from "../src/db/migracoes/0004_seguranca_cadastro";
import * as m0005 from "../src/db/migracoes/0005_link_geral";
import * as m0006 from "../src/db/migracoes/0006_links_gerais_por_tipo";
import * as m0007 from "../src/db/migracoes/0007_aporte_direto_e_comissao_rendimento";
import * as m0008 from "../src/db/migracoes/0008_saques";
import * as m0009 from "../src/db/migracoes/0009_configuracoes";
import * as m0010 from "../src/db/migracoes/0010_lotes";
import * as m0011 from "../src/db/migracoes/0011_contratos";
import { criarDbPostgresTeste } from "./postgres-teste";

const ATE_0011 = {
    "0001_contas_e_sessoes": m0001,
    "0002_convites_e_solicitacoes": m0002,
    "0003_aportes_e_comissoes": m0003,
    "0004_seguranca_cadastro": m0004,
    "0005_link_geral": m0005,
    "0006_links_gerais_por_tipo": m0006,
    "0007_aporte_direto_e_comissao_rendimento": m0007,
    "0008_saques": m0008,
    "0009_configuracoes": m0009,
    "0010_lotes": m0010,
    "0011_contratos": m0011,
};

const conta = (id: string, perfil: string, indicador: string | null) => ({
    id,
    nome: `Conta ${id}`,
    cpf: null,
    email: `${id}@teste.local`,
    perfil,
    status: "ativo",
    indicador_id: indicador,
    origem: "manual",
    criado_em: "2026-12-01T00:00:00.000Z",
    atualizado_em: "2026-12-01T00:00:00.000Z",
});

describe("Migração 0012: perfil único", () => {
    it("consultores e investidores viram \"usuario\"; só quem era consultor entra com a comissão liberada", async () => {
        const db: any = process.env.TESTE_BANCO === "postgres" ? await criarDbPostgresTeste() : criarDb(":memory:");
        try {
            const r = await new Migrator({ db, provider: { getMigrations: async () => ATE_0011 } }).migrateToLatest();
            expect(r.error).toBeUndefined();
            await db.insertInto("usuarios").values([conta("adm", "admin", null), conta("cons", "consultor", null), conta("inv", "usuario", "cons")]).execute();
            await db
                .insertInto("convites")
                .values({ id: "conv", codigo: "CONSULTOR1", consultor_id: "cons", tipo: "consultor", ativo: 1, criado_em: "2026-12-01T00:00:00.000Z", expira_em: "2099-01-01T00:00:00.000Z", renovado_em: null })
                .execute();
            await db
                .insertInto("documentos")
                .values({ id: "doc", chave_armazenamento: "doc", nome_original: "rg.pdf", tipo_mime: "application/pdf", tamanho_bytes: 1, sha256: "x", enviado_em: "2026-12-01T00:00:00.000Z" })
                .execute();
            await db
                .insertInto("solicitacoes_cadastro")
                .values({
                    id: "sol",
                    convite_id: "conv",
                    convite_geral_id: null,
                    indicador_id: "cons",
                    perfil_solicitado: "consultor",
                    nome: "Pedido Antigo",
                    cpf: "52998224725",
                    email: "pedido@teste.local",
                    data_nascimento: "1990-01-01",
                    logradouro: "Rua A",
                    numero: "1",
                    bairro: "Centro",
                    cidade: "São Paulo",
                    uf: "SP",
                    cep: "01001000",
                    documento_id: "doc",
                    status: "pendente",
                    criado_em: "2026-12-01T00:00:00.000Z",
                })
                .execute();

            expect(await migrarParaUltima(db)).toEqual(["0012_perfil_unico", "0013_pagamentos_e_notificacoes", "0014_trocar_senha", "0015_cadastros_barrados", "0016_quem_indicou", "0017_bonus_niveis", "0018_chave_pix_e_taxa_saque", "0019_cartas_fianca", "0020_pedido_documento", "0021_sonho", "0022_sonho_valor", "0023_sonho_no_cadastro"]);
            const contas = await db.selectFrom("usuarios").select(["id", "perfil", "comissao_liberada", "indicador_id"]).orderBy("id").execute();
            expect(contas).toEqual([
                { id: "adm", perfil: "admin", comissao_liberada: 0, indicador_id: null },
                { id: "cons", perfil: "usuario", comissao_liberada: 1, indicador_id: null },
                { id: "inv", perfil: "usuario", comissao_liberada: 0, indicador_id: "cons" },
            ]);
            expect((await db.selectFrom("solicitacoes_cadastro").select("perfil_solicitado").executeTakeFirst()).perfil_solicitado).toBe("usuario");
        } finally {
            await db.destroy();
        }
    });
});
