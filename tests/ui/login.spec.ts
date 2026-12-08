import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.describe("Tela de login (visual)", () => {
    test("mostra o formulário, passa no axe e Entrar leva ao painel", async ({ page }, info) => {
        await page.goto("/login");
        await expect(page.getByRole("heading", { name: "Entrar na sua conta" })).toBeVisible();
        await expect(page.getByRole("img", { name: "ELEV Investing" })).toBeVisible();
        const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
        expect(r.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
        await page.screenshot({ path: `test-results/telas/${info.project.name}/login.png`, fullPage: true });

        await page.getByLabel("E-mail").fill("maria@email.com");
        await page.locator("#login-senha").fill("segredo");
        await page.getByRole("button", { name: "Entrar" }).click();
        await expect(page).toHaveURL(/\/$/);
        await expect(page.getByRole("heading", { level: 1 })).toHaveText("Visão geral");
    });

    test("esqueci minha senha: pede o e-mail, confirma o envio e volta ao login", async ({ page }, info) => {
        await page.goto("/login");
        await page.getByRole("button", { name: "Esqueci minha senha" }).click();
        const titulo = page.getByRole("heading", { name: "Recuperar senha" });
        await expect(titulo).toBeVisible();
        await expect(titulo).toBeFocused();
        await page.screenshot({ path: `test-results/telas/${info.project.name}/login-recuperar.png`, fullPage: true });

        await page.getByLabel("E-mail").fill("maria@email.com");
        await page.getByRole("button", { name: "Enviar link de recuperação" }).click();
        await expect(page.getByRole("heading", { name: "Verifique seu e-mail" })).toBeFocused();
        await expect(page.getByRole("region", { name: "Verifique seu e-mail" })).toContainText("maria@email.com");
        const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
        expect(r.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
        await page.screenshot({ path: `test-results/telas/${info.project.name}/login-enviado.png`, fullPage: true });

        await page.getByRole("button", { name: "Voltar para o login" }).click();
        await expect(page.getByRole("heading", { name: "Entrar na sua conta" })).toBeFocused();
    });

    test("Sair no painel volta para a tela de login", async ({ page }, info) => {
        await page.goto("/");
        if (info.project.name === "celular") {
            await page.getByRole("button", { name: "Mais", exact: true }).click();
            const folha = page.getByRole("dialog", { name: "Mais opções" });
            await page.waitForTimeout(400);
            await page.screenshot({ path: `test-results/telas/${info.project.name}/folha-sair.png` });
            await folha.getByRole("button", { name: "Sair" }).click();
        } else {
            await page.getByRole("navigation", { name: "Navegação principal" }).getByRole("button", { name: "Sair" }).click();
        }
        await expect(page).toHaveURL(/\/login$/);
        await expect(page.getByRole("heading", { name: "Entrar na sua conta" })).toBeVisible();
    });
});
