import { type Migration, Migrator } from "kysely/migration";
import type { Db } from "./conexao";
import * as m0001 from "./migracoes/0001_contas_e_sessoes";
import * as m0002 from "./migracoes/0002_convites_e_solicitacoes";
import * as m0003 from "./migracoes/0003_aportes_e_comissoes";
import * as m0004 from "./migracoes/0004_seguranca_cadastro";
import * as m0005 from "./migracoes/0005_link_geral";
import * as m0006 from "./migracoes/0006_links_gerais_por_tipo";
import * as m0007 from "./migracoes/0007_aporte_direto_e_comissao_rendimento";
import * as m0008 from "./migracoes/0008_saques";
import * as m0009 from "./migracoes/0009_configuracoes";
import * as m0010 from "./migracoes/0010_lotes";
import * as m0011 from "./migracoes/0011_contratos";
import * as m0012 from "./migracoes/0012_perfil_unico";
import * as m0013 from "./migracoes/0013_pagamentos_e_notificacoes";
import * as m0014 from "./migracoes/0014_trocar_senha";
import * as m0015 from "./migracoes/0015_cadastros_barrados";
import * as m0016 from "./migracoes/0016_quem_indicou";
import * as m0017 from "./migracoes/0017_bonus_niveis";
import * as m0018 from "./migracoes/0018_chave_pix_e_taxa_saque";
import * as m0019 from "./migracoes/0019_cartas_fianca";
import * as m0020 from "./migracoes/0020_pedido_documento";
import * as m0021 from "./migracoes/0021_sonho";
import * as m0022 from "./migracoes/0022_sonho_valor";
import * as m0023 from "./migracoes/0023_sonho_no_cadastro";

/**
 * Lista explícita das migrações, em ordem. Para criar uma nova: adicione o arquivo
 * em ./migracoes com up/down e registre aqui. Migrações nunca apagam dados existentes;
 * só criam ou alteram estrutura (o "down" existe apenas para desenvolvimento).
 */
const migracoes: Record<string, Migration> = {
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
    "0012_perfil_unico": m0012,
    "0013_pagamentos_e_notificacoes": m0013,
    "0014_trocar_senha": m0014,
    "0015_cadastros_barrados": m0015,
    "0016_quem_indicou": m0016,
    "0017_bonus_niveis": m0017,
    "0018_chave_pix_e_taxa_saque": m0018,
    "0019_cartas_fianca": m0019,
    "0020_pedido_documento": m0020,
    "0021_sonho": m0021,
    "0022_sonho_valor": m0022,
    "0023_sonho_no_cadastro": m0023,
};

export const migrarParaUltima = async (db: Db): Promise<string[]> => {
    const migrator = new Migrator({ db, provider: { getMigrations: async () => migracoes } });
    const { error, results } = await migrator.migrateToLatest();
    if (error) throw error;
    return (results ?? []).filter((r) => r.status === "Success").map((r) => r.migrationName);
};

/** Só para testes de migração: leva o banco até a migração `nome` (inclusive). */
export const migrarAte = async (db: Db, nome: string): Promise<void> => {
    const migrator = new Migrator({ db, provider: { getMigrations: async () => migracoes } });
    const { error } = await migrator.migrateTo(nome);
    if (error) throw error;
};
