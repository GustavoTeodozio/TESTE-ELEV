import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { abrirPagina } from "./helpers";
import { estadoDe } from "./personas";

test.describe("Assistente IA (em breve)", () => {
    test("a página mostra o aviso e a conversa de exemplo fica fora do alcance do teclado", async ({ page }, info) => {
        await abrirPagina(page, "Assistente IA");
        const aviso = page.getByRole("region", { name: "Assistente com IA" });
        await expect(aviso).toContainText("Em breve");
        // a conversa desfocada não é lida nem recebe foco
        await expect(page.getByRole("log", { name: "Conversa com o assistente" })).toHaveCount(0);
        await expect(page.locator(".elev-em-breve-fundo")).toHaveAttribute("inert", "");
        await expect(page.getByRole("textbox", { name: "Pergunte sobre sua carteira" })).toHaveCount(0);
        const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
        expect(r.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
        await page.screenshot({ path: `test-results/telas/${info.project.name}/assistente-em-breve.png`, fullPage: true });
    });

    test("no menu, o Assistente IA vem por último, com o selo “Em breve”", async ({ page }, info) => {
        test.skip(info.project.name !== "desktop", "selo só no menu lateral");
        await page.goto("/");
        const nav = page.getByRole("navigation", { name: "Navegação principal" });
        const item = nav.getByRole("button", { name: "Assistente IA", exact: true });
        await expect(item).toBeVisible();
        await expect(item).toContainText("Em breve");
        await expect(nav.locator(".elev-rail-grupo-embreve")).toContainText(/Premiações.*Carta fiança.*Assistente IA/);
        await expect(page.getByRole("button", { name: "Me explica" })).toHaveCount(0);
    });

    test("Premiações, Carta fiança e Assistente IA aparecem com “Em breve” em todos os tamanhos", async ({ page }, info) => {
        await page.goto("/");
        const nav = page.getByRole("navigation", { name: "Navegação principal" });
        await nav.waitFor();
        if (info.project.name === "celular") {
            await nav.getByRole("button", { name: "Mais", exact: true }).click();
            const bloco = page.getByRole("dialog", { name: "Mais opções" }).getByRole("list", { name: "Em breve" });
            await expect(bloco).toContainText(/Premiações.*Carta fiança.*Assistente IA/);
            const premiacoes = bloco.locator(".elev-sheet-item-embreve", { hasText: "Premiações" });
            await expect(premiacoes).toContainText("Em breve");
            await expect(premiacoes).toHaveAttribute("aria-disabled", "true");
            for (const nome of ["Carta fiança", "Assistente IA"]) await expect(bloco.getByRole("button", { name: nome })).toContainText("Em breve");
            await page.screenshot({ path: `test-results/telas/${info.project.name}/menu-em-breve.png` });
        } else {
            await expect(nav.locator(".elev-rail-grupo-embreve")).toContainText(/Premiações.*Carta fiança.*Assistente IA/);
            await expect(nav.locator(".elev-rail-embreve", { hasText: "Premiações" })).toHaveAttribute("aria-disabled", "true");
            for (const nome of ["Carta fiança", "Assistente IA"]) await expect(nav.getByRole("button", { name: nome })).toBeVisible();
        }
    });

    test("a Carta fiança abre o aviso de que chega em até 7 dias", async ({ page }, info) => {
        await abrirPagina(page, "Carta fiança");
        const aviso = page.getByRole("region", { name: "Carta fiança" });
        await expect(aviso).toContainText("Em breve");
        await expect(aviso).toContainText("A carta-fiança será disponibilizada em até 7 dias para download nesta área assim que emitida pela seguradora.");
        const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
        expect(r.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
        await page.screenshot({ path: `test-results/telas/${info.project.name}/carta-fianca.png`, fullPage: true });
    });
});

test.describe("Rentabilidade (Igor)", () => {
    test.use({ storageState: estadoDe("usuario") });

    test("mês atual, indicadores do contrato e navegação entre meses", async ({ page }, info) => {
        await abrirPagina(page, "Rentabilidade");
        const seletor = page.getByRole("group", { name: "Mês exibido" });
        // os aportes de Igor são de dezembro de 2026: começa no mês atual, sem mês anterior
        await expect(seletor).toContainText("Dezembro de 2026");
        await expect(seletor.getByRole("button", { name: "Mês anterior" })).toBeDisabled();
        const kpis = page.getByRole("region", { name: "Indicadores" });
        await expect(kpis).toContainText("Carteira");
        await expect(kpis).toContainText("4 lotes");
        await expect(kpis).toContainText("AU, AUTO, MOBI e IMB");
        await expect(page.getByRole("region", { name: "O que mudou" })).toContainText("Seu rendimento segue fixo em 3% ao mês.");
        await expect(page.getByRole("region", { name: "O que mudou" })).toContainText("Novo aporte de");

        await seletor.getByRole("button", { name: "Próximo mês" }).click();
        await expect(seletor).toContainText("Janeiro de 2027");
        await expect(kpis).toContainText("rendimento fixo do contrato");
        const lancs = page.getByRole("region", { name: "Lançamentos de Janeiro de 2027" });
        await expect(lancs).toContainText("Rendimento do contrato");
        await expect(lancs).toContainText("(a creditar)");
        const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
        expect(r.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
        await page.screenshot({ path: `test-results/telas/${info.project.name}/rentabilidade.png`, fullPage: true });
    });

    test("barras do ciclo sobem mês a mês e o informe do mês é baixado", async ({ page }) => {
        await abrirPagina(page, "Rentabilidade");
        const barras = page.getByRole("list", { name: "Rendimento acumulado por mês" }).getByRole("listitem");
        expect(await barras.count()).toBeGreaterThanOrEqual(12);
        const textos = await barras.allTextContents();
        const valores = textos.map((t) => Number(/R\$\s?([\d.]+,\d{2})/.exec(t)![1]!.replace(/\./g, "").replace(",", ".")));
        for (let i = 1; i < valores.length; i++) expect(valores[i]!, `mês ${i}`).toBeGreaterThanOrEqual(valores[i - 1]!);
        const download = page.waitForEvent("download");
        await page.getByRole("button", { name: /Informe de rendimentos/ }).click();
        expect((await download).suggestedFilename()).toBe("informe-rendimentos-Dez-2026.txt");
    });
});
