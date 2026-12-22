import { type Kysely, sql } from "kysely";

/**
 * Bônus único sobre o aporte em três níveis (pedido de 21/12/2026): Executivo 5% (já era), 1º ascendente 2% e 2º ascendente 1%.
 * As comissões mensais sobre o rendimento (20% · 15% · 10%) não mudam.
 * Vale também para os aportes já lançados no Modelo B: o ascendente ganha a parcela inicial e o total do ciclo sobe junto.
 * Arredondamento igual ao do sistema (aplicarBps = Math.round), em conta inteira para dar o mesmo no SQLite e no Postgres.
 */
const ajustar = (posicao: string, bps: number) =>
    sql`update comissoes_simuladas
        set taxa_unica_bps = ${sql.raw(String(bps))},
            parcela_inicial_centavos = ((select a.principal_centavos from aportes_simulados a where a.id = comissoes_simuladas.aporte_id) * ${sql.raw(String(bps))} + 5000) / 10000,
            total_centavos = total_centavos - parcela_inicial_centavos
                + ((select a.principal_centavos from aportes_simulados a where a.id = comissoes_simuladas.aporte_id) * ${sql.raw(String(bps))} + 5000) / 10000
        where posicao = ${posicao}
          and aporte_id in (select id from aportes_simulados where plano = 'modelo_b_rendimento')`;

export async function up(db: Kysely<any>): Promise<void> {
    await ajustar("ascendente_1", 200).execute(db);
    await ajustar("ascendente_2", 100).execute(db);
}

export async function down(db: Kysely<any>): Promise<void> {
    await ajustar("ascendente_1", 0).execute(db);
    await ajustar("ascendente_2", 0).execute(db);
}
