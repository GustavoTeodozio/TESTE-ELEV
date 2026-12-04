import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { abrirPagina } from "./helpers";

test.describe("Assistente “Me explica minha carteira”", () => {
    test("explica setembro citando lançamentos e leva ao fechamento do mês", async ({ page }) => {
        await abrirPagina(page, "Rentabilidade");
        const chat = page.getByRole("log", { name: "Conversa com o assistente" });
        await page.getByLabel("Pergunte sobre sua carteira").fill("Por que setembro caiu?");
        await page.getByRole("button", { name: "Enviar pergunta" }).click();
        await expect(chat).toContainText("Setembro fechou em −R$ 200,00");
        await expect(chat).toContainText("elétricos usados caíram 8%");
        // a fonte leva ao lançamento no fechamento mensal, em destaque
        await chat.getByRole("button", { name: /Ajuste a mercado do BYD Dolphin/ }).click();
        await expect(page.locator(".elev-mes-nav strong")).toHaveText("Setembro de 2026");
        await expect(page.locator("tr.elev-linha-destaque")).toContainText("Ajuste a mercado do BYD Dolphin");
    });

    test("simula alta de preço do elétrico por marca", async ({ page }) => {
        await abrirPagina(page, "Rentabilidade");
        const chat = page.getByRole("log", { name: "Conversa com o assistente" });
        await page.getByRole("button", { name: "E se o preço do elétrico da BYD subir 10%?" }).click();
        await expect(chat).toContainText("Veículos afetados: BYD Dolphin 2023");
        await expect(chat).toContainText("37,4% → 44,0%");
        await page.getByLabel("Pergunte sobre sua carteira").fill("e se os carros a combustão caírem 5%");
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

test.describe("Simulador de estresse", () => {
    test("premissas mexem no resultado e na cobertura", async ({ page }) => {
        await abrirPagina(page, "Simulador");
        const card = page.locator("section.elev-card", { hasText: "Simulador de estresse da operação" });
        await expect(card).toContainText("Cenário-base");
        await expect(card).toContainText("Cobre o custo total");
        const parado = page.getByRole("slider", { name: "Tempo de inatividade" });
        await parado.focus();
        for (let i = 0; i < 6; i++) await page.keyboard.press("ArrowRight"); // +30 dias
        await expect(card).toContainText("+30 dias");
        await expect(card).toContainText("Não cobre a remuneração dos investidores");
        await card.getByRole("button", { name: "Restaurar" }).click();
        await expect(card).toContainText("Cenário-base");
    });
});

test.describe("Fechamento mensal", () => {
    test("navega entre meses e baixa os documentos do período", async ({ page }) => {
        await abrirPagina(page, "Rentabilidade");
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
