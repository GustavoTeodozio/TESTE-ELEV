import { describe, expect, it } from "vitest";
import { criarDb } from "../src/db/conexao";
import { migrarAte, migrarParaUltima } from "../src/db/migrar";
import { criarDbPostgresTeste } from "./postgres-teste";

const agora = "2026-12-01T00:00:00.000Z";

describe("Migração 0018: chave Pix cadastrada e taxa do saque", () => {
    it("os saques já feitos continuam lá, com taxa 0; a tabela passa a aceitar CNPJ, celular e chave aleatória", async () => {
        const db: any = process.env.TESTE_BANCO === "postgres" ? await criarDbPostgresTeste() : criarDb(":memory:");
        try {
            await migrarAte(db, "0017_bonus_niveis");
            await db
                .insertInto("usuarios")
                .values({ id: "u", nome: "Conta U", cpf: "52998224725", email: "u@teste.local", perfil: "usuario", status: "ativo", indicador_id: null, origem: "manual", criado_em: agora, atualizado_em: agora })
                .execute();
            const antigo = { id: "s1", usuario_id: "u", tipo: "rendimento", valor_centavos: 150_00, chave_pix_tipo: "email", chave_pix: "u@teste.local", status: "pago", motivo_recusa: null, criado_em: agora, analisado_por: null, analisado_em: agora, pago_em: agora };
            await db.insertInto("saques").values(antigo).execute();
            // antes da 0018, só CPF e e-mail
            await expect(db.insertInto("saques").values({ ...antigo, id: "x", chave_pix_tipo: "celular" }).execute()).rejects.toThrow();

            await migrarParaUltima(db);
            expect(await db.selectFrom("saques").selectAll().execute()).toEqual([{ ...antigo, taxa_centavos: 0 }]);
            expect(await db.selectFrom("usuarios").select(["chave_pix_tipo", "chave_pix"]).execute()).toEqual([{ chave_pix_tipo: null, chave_pix: null }]);
            for (const [i, tipo] of ["cnpj", "celular", "aleatoria"].entries()) {
                await db.insertInto("saques").values({ ...antigo, id: `n${i}`, chave_pix_tipo: tipo, taxa_centavos: 5_00 }).execute();
            }
            await expect(db.insertInto("saques").values({ ...antigo, id: "y", chave_pix_tipo: "telefone" }).execute()).rejects.toThrow();
            expect(Number((await db.selectFrom("saques").select((e: any) => e.fn.countAll().as("n")).executeTakeFirst()).n)).toBe(4);
        } finally {
            await db.destroy();
        }
    });
});
