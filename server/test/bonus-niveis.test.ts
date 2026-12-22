import { describe, expect, it } from "vitest";
import { criarDb } from "../src/db/conexao";
import { migrarParaUltima } from "../src/db/migrar";
import * as m0017 from "../src/db/migracoes/0017_bonus_niveis";
import { criarDbPostgresTeste } from "./postgres-teste";

const agora = "2026-12-01T00:00:00.000Z";
const conta = (id: string, indicador: string | null) => ({
    id,
    nome: `Conta ${id}`,
    cpf: null,
    email: `${id}@teste.local`,
    perfil: "usuario",
    status: "ativo",
    indicador_id: indicador,
    origem: "manual",
    criado_em: agora,
    atualizado_em: agora,
});
const aporte = (id: string, plano: string, principal: number) => ({
    id,
    investidor_id: "inv",
    captador_id: "c",
    plano,
    principal_centavos: principal,
    data_aporte: "2026-12-01",
    vencimento: "2027-12-01",
    prazo_meses: 12,
    taxa_investidor_mes_bps: 300,
    rendimento_total_centavos: 0,
    criado_por: "c",
    criado_em: agora,
    status: "ativo",
    pagamento_confirmado_em: agora,
    pagamento_confirmado_por: null,
    contrato_assinado_id: null,
    contrato_assinado_em: null,
});
const comissao = (id: string, aporteId: string, beneficiario: string, posicao: string, unica: number, inicial: number, mensal: number) => ({
    id,
    aporte_id: aporteId,
    beneficiario_id: beneficiario,
    beneficiario_nome: `Conta ${beneficiario}`,
    posicao,
    taxa_unica_bps: unica,
    taxa_mensal_bps: 0,
    meses: 12,
    parcela_inicial_centavos: inicial,
    parcela_mensal_centavos: mensal,
    total_centavos: inicial + 12 * mensal,
    percentual_rendimento_bps: null,
});

describe("Migração 0017: bônus de 2% e 1% para o 2º e o 3º nível nos aportes já lançados", () => {
    it("o Modelo B ganha a parcela inicial nos ascendentes (arredondada como no sistema); o Modelo A e o Executivo não mudam; rodar de novo não soma duas vezes", async () => {
        const db: any = process.env.TESTE_BANCO === "postgres" ? await criarDbPostgresTeste() : criarDb(":memory:");
        try {
            await migrarParaUltima(db);
            await db.insertInto("usuarios").values([conta("a", null), conta("b", "a"), conta("c", "b"), conta("inv", "c")]).execute();
            // R$ 12.345,67: 2% = 246,9134 → 246,91; 1% = 123,4567 → 123,46
            await db.insertInto("aportes_simulados").values([aporte("ab", "modelo_b_rendimento", 1_234_567), aporte("aa", "modelo_a_revisado", 1_000_000)]).execute();
            await db
                .insertInto("comissoes_simuladas")
                .values([
                    comissao("b1", "ab", "c", "captador", 500, 61_728, 7_407),
                    comissao("b2", "ab", "b", "ascendente_1", 0, 0, 5_556),
                    comissao("b3", "ab", "a", "ascendente_2", 0, 0, 3_704),
                    comissao("a2", "aa", "b", "ascendente_1", 0, 0, 5_000),
                ])
                .execute();

            await m0017.up(db);
            await m0017.up(db); // de novo: o resultado é o mesmo

            const linhas = await db.selectFrom("comissoes_simuladas").select(["id", "taxa_unica_bps", "parcela_inicial_centavos", "total_centavos"]).orderBy("id").execute();
            expect(linhas.map((l: any) => ({ ...l, taxa_unica_bps: Number(l.taxa_unica_bps), parcela_inicial_centavos: Number(l.parcela_inicial_centavos), total_centavos: Number(l.total_centavos) }))).toEqual([
                { id: "a2", taxa_unica_bps: 0, parcela_inicial_centavos: 0, total_centavos: 60_000 },
                { id: "b1", taxa_unica_bps: 500, parcela_inicial_centavos: 61_728, total_centavos: 61_728 + 12 * 7_407 },
                { id: "b2", taxa_unica_bps: 200, parcela_inicial_centavos: 24_691, total_centavos: 24_691 + 12 * 5_556 },
                { id: "b3", taxa_unica_bps: 100, parcela_inicial_centavos: 12_346, total_centavos: 12_346 + 12 * 3_704 },
            ]);

            await m0017.down(db);
            const b2 = await db.selectFrom("comissoes_simuladas").select(["parcela_inicial_centavos", "total_centavos"]).where("id", "=", "b2").executeTakeFirst();
            expect({ inicial: Number(b2.parcela_inicial_centavos), total: Number(b2.total_centavos) }).toEqual({ inicial: 0, total: 12 * 5_556 });
        } finally {
            await db.destroy();
        }
    });
});
