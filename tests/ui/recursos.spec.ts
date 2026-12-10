import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { abrirPagina } from "./helpers";

test.describe("Assistente “Me explica minha carteira”", () => {
    test("explica setembro citando lançamentos e leva ao fechamento do mês", async ({ page }) => {
        await abrirPagina(page, "Assistente");
        const chat = page.getByRole("log", { name: "Conversa com o assistente" }).first();
        await page.getByLabel("Pergunte sobre sua carteira").first().fill("Por que setembro caiu?");
        await page.getByRole("button", { name: "Enviar pergunta" }).click();
        await expect(chat).toContainText("Setembro fechou em −R$ 200,00");
        await expect(chat).toContainText("elétricos usados caíram 8%");
        // a fonte leva ao lançamento no fechamento mensal, em destaque
        await chat.getByRole("button", { name: /Ajuste a mercado do BYD Dolphin/ }).click();
        await expect(page.locator(".elev-mes-nav strong")).toHaveText("Setembro de 2026");
        await expect(page.locator("tr.elev-linha-destaque")).toContainText("Ajuste a mercado do BYD Dolphin");
    });

    test("simula alta de preço do elétrico por marca", async ({ page }) => {
        await abrirPagina(page, "Assistente");
        const chat = page.getByRole("log", { name: "Conversa com o assistente" }).first();
        await page.getByRole("button", { name: "E se o preço do elétrico da BYD subir 10%?" }).first().click();
        await expect(chat).toContainText("Veículos afetados: BYD Dolphin 2023");
        await expect(chat).toContainText("37,4% → 44,0%");
        await page.getByLabel("Pergunte sobre sua carteira").first().fill("e se os carros a combustão caírem 5%");
        await page.keyboard.press("Enter");
        await expect(chat).toContainText("37,4% → 21,5%");
        await expect(chat).toContainText("não o custo total");
    });

    test("painel lateral do gráfico abre na visão geral", async ({ page }) => {
        await abrirPagina(page, "Visão geral");
        await page.getByRole("button", { name: "Me explica" }).click();
        const painel = page.getByRole("dialog", { name: "Me explica minha carteira" });
        await expect(painel).toBeVisible();
        await painel.getByRole("button", { name: "Qual foi o melhor mês?" }).click();
        await expect(painel).toContainText("O melhor mês até agora foi novembro");
        const r = await new AxeBuilder({ page }).include(".elev-painel").withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
        expect(r.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    });
});

test.describe("Fechamento mensal", () => {
    test("navega entre meses e baixa os documentos do período", async ({ page }) => {
        await abrirPagina(page, "Assistente");
        await expect(page.locator(".elev-mes-nav strong")).toHaveText("Novembro de 2026");
        await page.getByRole("button", { name: "Mês anterior" }).click();
        await page.getByRole("button", { name: "Mês anterior" }).click();
        await expect(page.locator(".elev-mes-nav strong")).toHaveText("Setembro de 2026");
        await expect(page.getByRole("region", { name: "Lançamentos de Setembro de 2026" })).toContainText("Reparo no sistema de recarga");
        const download = page.waitForEvent("download");
        await page.getByRole("button", { name: /Lançamentos do mês/ }).click();
        expect((await download).suggestedFilename()).toBe("lancamentos-Set-2026.csv");
    });
});

test.describe("Rentabilidade por lote", () => {
    test("mostra só os lotes da carteira, sem revendas de veículos", async ({ page }) => {
        await abrirPagina(page, "Rentabilidade");
        const tabela = page.getByRole("region", { name: "Rentabilidade por lote" });
        for (const lote of ["LOTE AU 1226", "LOTE AUTO 1226", "LOTE MOBI 1226", "LOTE IMB 1226"]) await expect(tabela).toContainText(lote);
        await expect(page.getByText("Fechamento mensal")).toHaveCount(0);
        await expect(page.getByRole("log", { name: "Conversa com o assistente" })).toHaveCount(0);
        await expect(page.locator("main")).not.toContainText("Venda do");
    });
});
