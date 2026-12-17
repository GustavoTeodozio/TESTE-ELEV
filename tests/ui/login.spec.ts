import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { PERSONAS, SEM_SESSAO } from "./personas";

test.use({ storageState: SEM_SESSAO });

test.describe("Tela de login", () => {
    test("sem sessão, o painel manda para o login e volta à página pedida", async ({ page }) => {
        await page.goto("/rentabilidade");
        await expect(page).toHaveURL(/\/login\?voltar=\/rentabilidade$/);
        await page.getByLabel("E-mail").fill(PERSONAS.usuario.email);
        await page.locator("#login-senha").fill(PERSONAS.usuario.senha);
        await page.getByRole("button", { name: "Entrar" }).click();
        await expect(page).toHaveURL(/\/rentabilidade$/);
        await expect(page.getByRole("heading", { level: 1 })).toHaveText("Rentabilidade");
    });

    test("na página inicial, o login fica com o endereço limpo, sem ?voltar", async ({ page }) => {
        await page.goto("/");
        await expect(page).toHaveURL(/\/login$/);
        await page.getByLabel("E-mail").fill(PERSONAS.usuario.email);
        await page.locator("#login-senha").fill(PERSONAS.usuario.senha);
        await page.getByRole("button", { name: "Entrar" }).click();
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await expect(page).not.toHaveURL(/login/);
    });

    test("senha errada mostra o erro e não entra", async ({ page }) => {
        await page.goto("/login");
        await page.getByLabel("E-mail").fill(PERSONAS.usuario.email);
        await page.locator("#login-senha").fill("senha-errada");
        await page.getByRole("button", { name: "Entrar" }).click();
        await expect(page.getByText("E-mail ou senha incorretos.")).toBeVisible();
        await expect(page).toHaveURL(/\/login$/);
    });

    test("mostra o formulário, passa no axe e Entrar leva ao painel", async ({ page }, info) => {
        await page.goto("/login");
        await expect(page.getByRole("heading", { name: "Entrar", exact: true })).toBeVisible();
        await expect(page.getByRole("img", { name: "ELEV Invest", exact: true })).toBeVisible();
        const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
        expect(r.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
        await page.screenshot({ path: `test-results/telas/${info.project.name}/login.png`, fullPage: true });

        await page.getByLabel("E-mail").fill(PERSONAS.usuario.email);
        await page.locator("#login-senha").fill(PERSONAS.usuario.senha);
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
        await expect(page.getByRole("heading", { name: "Entrar", exact: true })).toBeFocused();
    });

    test("Sair no painel volta para a tela de login", async ({ page }, info) => {
        // sessão própria (sair invalida o cookie; não pode ser a sessão compartilhada das personas)
        await page.request.post("/api/auth/login", { data: PERSONAS.usuario });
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
        await expect(page.getByRole("heading", { name: "Entrar", exact: true })).toBeVisible();
        await page.goto("/");
        await expect(page).toHaveURL(/\/login/); // a sessão acabou de verdade
    });
});

test.describe("Telas de acesso no celular (iPhone)", () => {
    // tamanhos de iPhone: SE, 13/14, 15 Pro Max
    for (const tela of [{ width: 375, height: 667 }, { width: 390, height: 844 }, { width: 430, height: 932 }]) {
        test(`${tela.width}px: o formulário ocupa a tela toda e nada passa da borda`, async ({ page }, info) => {
            test.skip(info.project.name !== "celular", "só no celular");
            await page.setViewportSize(tela);
            for (const caminho of ["/login", "/definir-senha?token=x"]) {
                await page.goto(caminho);
                const area = page.locator(".elev-acesso-area");
                await expect(area).toBeVisible();
                const caixa = (await area.boundingBox())!;
                expect(caixa.width, `${caminho}: largura do formulário`).toBeGreaterThan(tela.width - 40);
                const sobra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
                expect(sobra, `${caminho}: rolagem para o lado`).toBe(0);
                // abaixo de 16 px, o Safari do iPhone dá zoom ao tocar no campo
                const fontes = await page.$$eval("input:not([type=checkbox]):not([type=radio])", (els) => els.map((e) => parseFloat(getComputedStyle(e).fontSize)));
                for (const px of fontes) expect(px, `${caminho}: letra dos campos`).toBeGreaterThanOrEqual(16);
            }
            await page.goto("/login");
            await page.screenshot({ path: info.outputPath(`login-${tela.width}.png`), fullPage: true });
        });
    }
});
