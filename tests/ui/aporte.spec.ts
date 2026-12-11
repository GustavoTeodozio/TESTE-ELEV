import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { abrirPagina, irPara } from "./helpers";
import { estadoDe } from "./personas";

// aporte é do investidor (consultor não registra aporte)
test.use({ storageState: estadoDe("usuario") });

const cartao = (page: import("@playwright/test").Page) => page.getByRole("region", { name: "Novo aporte" });

test.describe("Novo aporte em Meus investimentos", () => {
    test.beforeEach(async ({ page }) => {
        await abrirPagina(page, "Meus investimentos");
        await expect(cartao(page)).toBeVisible();
    });

    test("“Invista aqui” do cabeçalho põe o foco no valor do aporte", async ({ page }) => {
        await page.getByRole("button", { name: "Invista aqui" }).click();
        await expect(page.getByLabel("Valor do aporte")).toBeFocused();
    });

    test("só pede o valor: sem data, investidor nem consultor captador", async ({ page }) => {
        await expect(cartao(page).getByLabel("Valor do aporte", { exact: true })).toBeVisible();
        for (const removido of ["Data do aporte", "Investidor", "Consultor captador", "Executivo"]) {
            await expect(cartao(page).getByLabel(removido, { exact: true }), `campo "${removido}" não deve existir`).toHaveCount(0);
        }
        await expect(cartao(page)).not.toContainText("Comissões");
        // o consultor de Igor aparece na prévia
        await expect(cartao(page)).toContainText("Carla");
    });

    test("confirmar vazio mostra o erro e marca o campo para o leitor de tela", async ({ page }) => {
        await page.getByRole("button", { name: "Confirmar aporte" }).click();
        await expect(page.getByText("Informe o valor do aporte.")).toBeVisible();
        await expect(page.locator("#ap-valor")).toHaveAttribute("aria-invalid", "true");
        await expect(page.locator("#ap-valor")).toHaveAttribute("aria-describedby", /\bap-valor-erro\b/);
        await expect(page.locator("#ap-valor")).toBeFocused();
    });

    test("prévia: R$ 100 mil, 3% a.m. por 12 meses", async ({ page }) => {
        await page.getByLabel("Valor do aporte").fill("100000");
        await page.getByLabel("Valor do aporte").blur();
        await expect(cartao(page)).toContainText("R$ 3.000,00"); // crédito mensal
        await expect(cartao(page)).toContainText("12 meses");
        await expect(cartao(page)).toContainText("R$ 136.000,00"); // total no vencimento
    });

    test("atalhos de valor preenchem o campo", async ({ page }) => {
        await cartao(page).getByRole("button", { name: "R$ 10.000" }).click();
        await expect(cartao(page).getByRole("button", { name: "R$ 10.000" })).toHaveAttribute("aria-pressed", "true");
        await expect(page.getByLabel("Valor do aporte")).toHaveValue(/R\$\s10\.000,00/);
        await expect(cartao(page)).toContainText("R$ 300,00");
    });

    test("aporte abaixo de R$ 1.000,00 não é aceito", async ({ page }) => {
        await page.getByLabel("Valor do aporte").fill("999");
        await page.getByLabel("Valor do aporte").blur();
        await page.getByRole("button", { name: "Confirmar aporte" }).click();
        await expect(page.getByText("O aporte mínimo é de R$ 1.000,00.")).toBeVisible();
    });

    test("confirma, mostra em Meus contratos e mantém após recarregar", async ({ page }) => {
        await page.getByLabel("Valor do aporte").fill("5432");
        await page.getByLabel("Valor do aporte").blur();
        await page.getByRole("button", { name: "Confirmar aporte" }).click();
        await expect(cartao(page).getByRole("status")).toContainText("R$ 5.432,00");
        await expect(cartao(page).getByRole("status")).toContainText("quando a ELEV confirmar o pagamento");
        const tabela = page.getByRole("region", { name: "Meus contratos" });
        await expect(tabela).toContainText("R$ 5.432,00");
        await expect(tabela).toContainText("Aguardando pagamento");
        await page.reload();
        await irPara(page, "Meus investimentos");
        await expect(page.getByRole("region", { name: "Meus contratos" })).toContainText("R$ 5.432,00");
    });

    test("acessibilidade da página (axe-core)", async ({ page }, info) => {
        const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
        expect(r.violations.map((v) => `[${v.impact}] ${v.id}: ${v.help} — ${v.nodes.length}×`)).toEqual([]);
        await page.screenshot({ path: `test-results/telas/${info.project.name}/meus-investimentos.png`, fullPage: true });
    });
});

test.describe("Atalho “Invista aqui” da Visão geral", () => {
    test("leva a Meus investimentos com o foco no valor", async ({ page }) => {
        await page.goto("/");
        await page.getByRole("button", { name: "Invista aqui" }).first().click();
        await expect(page.getByRole("heading", { level: 1 })).toHaveText("Meus investimentos");
        await expect(page.getByLabel("Valor do aporte")).toBeFocused();
    });
    test.describe("admin", () => {
        test.use({ storageState: estadoDe("admin") });
        test("o botão verde leva ao Novo aporte em modo prévia: nada é registrado", async ({ page }) => {
            await page.goto("/");
            await page.getByRole("button", { name: "Invista aqui" }).first().click();
            await expect(page.getByRole("heading", { level: 1 })).toHaveText("Meus investimentos");
            await expect(page.getByLabel("Valor do aporte")).toBeFocused();
            // contratos de exemplo: um ativo e um encerrado
            const contratos = page.getByRole("region", { name: "Tabela de contratos" });
            await expect(contratos.getByText("Ativo", { exact: true })).toBeVisible();
            await expect(contratos.getByText("Encerrado", { exact: true })).toBeVisible();
            let postou = false;
            page.on("request", (r) => {
                if (r.method() === "POST" && r.url().includes("/api/aportes")) postou = true;
            });
            await page.getByRole("button", { name: /R\$\s*5\.000/ }).click();
            await page.getByRole("button", { name: "Confirmar aporte" }).click();
            await expect(page.getByRole("status").filter({ hasText: "Prévia" })).toContainText("Só investidores registram aportes");
            expect(postou).toBe(false);
        });
    });
});
