import { expect, request, test } from "@playwright/test";
import { abrirPagina } from "./helpers";
import { estadoDe, PERSONAS } from "./personas";

/**
 * Contrato por aporte: o investidor baixa o PDF do contrato; o admin confirma o pagamento e anexa o assinado.
 * O teste do admin cria um aporte próprio do Ivo (valor único) para não mexer nos outros testes.
 */

test.describe("Contrato do investidor", () => {
    test.use({ storageState: estadoDe("usuario") });

    test("baixa o contrato em PDF do aporte em Meus contratos", async ({ page }) => {
        await abrirPagina(page, "Meus investimentos");
        const tabela = page.getByRole("region", { name: "Meus contratos" });
        const download = page.waitForEvent("download");
        await tabela.getByRole("button", { name: /^Baixar contrato do aporte de 01\/12\/2026, R\$\s100\.000,00$/ }).click();
        const arquivo = await download;
        expect(arquivo.suggestedFilename()).toMatch(/^contrato-elev-2026-12-01-[0-9a-f]{8}\.pdf$/);
        const conteudo = (await (await import("node:fs/promises")).readFile((await arquivo.path())!)).toString("latin1");
        expect(conteudo.startsWith("%PDF-1.4")).toBe(true);
        expect(conteudo).toContain("Igor Investidor");
        expect(conteudo).toContain("Pagamento confirmado pela ELEV");
    });
});

test.describe("Contrato no admin", () => {
    test.use({ storageState: estadoDe("admin") });

    test("confirma o pagamento e anexa o contrato assinado; o investidor baixa o assinado", async ({ page }, info) => {
        test.skip(info.project.name !== "desktop", "muda os dados da API; roda uma vez só");
        // Ivo registra um aporte: fica aguardando pagamento
        const ivo = await request.newContext({ baseURL: "http://localhost:5180" });
        expect((await ivo.post("/api/auth/login", { data: PERSONAS.usuarioSaque })).ok()).toBe(true);
        const novo = await ivo.post("/api/aportes", { data: { valorCentavos: 7_777_00 } });
        expect(novo.status()).toBe(201);
        expect((await novo.json()).status).toBe("aguardando_pagamento");

        await abrirPagina(page, "Comissões");
        const tabela = page.getByRole("region", { name: "Tabela de aportes registrados" });
        const rotulo = /Ivo Investidor • R\$\s7\.777,00/;
        await expect(tabela.getByRole("row").filter({ hasText: /R\$\s7\.777,00/ })).toContainText("Aguardando");
        await tabela.getByRole("button", { name: new RegExp(`^Confirmar pagamento do aporte de ${rotulo.source}$`) }).click();
        await expect(tabela.getByRole("row").filter({ hasText: /R\$\s7\.777,00/ })).toContainText("Confirmado");

        // anexar: só PDF
        const linha = tabela.getByRole("row").filter({ hasText: /R\$\s7\.777,00/ });
        const [escolha] = await Promise.all([page.waitForEvent("filechooser"), linha.getByRole("button", { name: /^Anexar contrato assinado \(PDF\)/ }).click()]);
        await escolha.setFiles({ name: "assinado.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n% assinado\n%%EOF") });
        await expect(linha.getByRole("button", { name: /^Trocar contrato assinado/ })).toBeVisible();
        await expect(linha.getByRole("button", { name: /^Baixar contrato assinado do aporte/ })).toBeVisible();

        const aporte = await novo.json();
        const assinado = await ivo.get(`/api/aportes/${aporte.id}/contrato-assinado`);
        expect(assinado.status()).toBe(200);
        expect((await assinado.body()).toString("latin1")).toContain("% assinado");
        await ivo.dispose();
    });

    test("marca um aporte como não pago: sai da tabela, vai para Não pagos e dá para desfazer", async ({ page }, info) => {
        test.skip(info.project.name !== "desktop", "muda os dados da API; roda uma vez só");
        const ivo = await request.newContext({ baseURL: "http://localhost:5180" });
        expect((await ivo.post("/api/auth/login", { data: PERSONAS.usuarioSaque })).ok()).toBe(true);
        expect((await ivo.post("/api/aportes", { data: { valorCentavos: 6_543_00 } })).status()).toBe(201);
        await ivo.dispose();

        await abrirPagina(page, "Comissões");
        const tabela = page.getByRole("region", { name: "Tabela de aportes registrados" });
        const linha = tabela.getByRole("row").filter({ hasText: /R\$\s6\.543,00/ });
        await linha.getByRole("button", { name: /^Marcar que o aporte de Ivo Investidor • R\$\s6\.543,00 não foi pago$/ }).click();
        await linha.getByRole("button", { name: /^Sim, o aporte de .* não foi pago$/ }).click();
        await expect(linha).toHaveCount(0);

        await page.getByRole("button", { name: "Mostrar" }).click();
        const naoPagos = page.getByRole("region", { name: "Tabela de aportes não pagos" });
        await expect(naoPagos).toContainText("Ivo Investidor");
        await naoPagos.getByRole("button", { name: /^Desfazer: voltar o aporte de Ivo Investidor • R\$\s6\.543,00/ }).click();
        await expect(naoPagos).not.toContainText("6.543,00");
        await expect(linha).toContainText("Aguardando");

        // confirmado à mão por engano: "Reverter" tira de novo da lista
        await linha.getByRole("button", { name: /^Confirmar pagamento do aporte de Ivo Investidor • R\$\s6\.543,00$/ }).click();
        await expect(linha).toContainText("Confirmado");
        await linha.getByRole("button", { name: /^Reverter: o aporte de Ivo Investidor • R\$\s6\.543,00 não foi pago$/ }).click();
        await linha.getByRole("button", { name: /^Sim, o aporte de .* não foi pago$/ }).click();
        await expect(linha).toHaveCount(0);
        await expect(naoPagos).toContainText("6.543,00");
    });
});
