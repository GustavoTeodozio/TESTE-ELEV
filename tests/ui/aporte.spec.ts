import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { abrirPagina, irPara } from "./helpers";
import { estadoDe } from "./personas";

// aporte é do investidor (consultor não registra aporte)
test.use({ storageState: estadoDe("usuario") });

test.describe("Cadastro de novo aporte", () => {
    test.beforeEach(async ({ page }) => {
        await abrirPagina(page, "Meus investimentos");
        await page.locator("section.elev-card", { hasText: "Aportes cadastrados" }).getByRole("button", { name: "Novo aporte" }).click();
        await expect(page.getByRole("dialog", { name: "Novo aporte" })).toBeVisible();
    });

    test("abre com foco dentro do diálogo e fecha com Esc", async ({ page }) => {
        const dialogo = page.getByRole("dialog", { name: "Novo aporte" });
        await expect(dialogo).toHaveAccessibleName("Novo aporte");
        expect(await dialogo.evaluate((d) => d.contains(document.activeElement)), "foco deve ir para dentro do diálogo").toBe(true);
        await page.keyboard.press("Escape");
        await expect(dialogo).toBeHidden();
    });

    test("só pede valor e data: sem investidor nem consultor captador", async ({ page }) => {
        for (const rotulo of ["Valor do aporte", "Data do aporte"]) {
            await expect(page.getByLabel(rotulo, { exact: true }), `campo "${rotulo}"`).toBeVisible();
        }
        const dialogo = page.getByRole("dialog", { name: "Novo aporte" });
        for (const removido of ["Investidor", "Consultor captador"]) {
            await expect(dialogo.getByLabel(removido, { exact: true }), `campo "${removido}" não deve existir`).toHaveCount(0);
        }
        await expect(dialogo).not.toContainText("Comissões");
    });

    test("enviar vazio mostra os erros e marca os campos", async ({ page }) => {
        await page.getByLabel("Data do aporte").fill("");
        await page.getByRole("button", { name: "Cadastrar aporte" }).click();
        for (const msg of ["Informe um valor maior que zero."]) {
            await expect(page.getByText(msg)).toBeVisible();
        }
        await expect(page.getByRole("dialog", { name: "Novo aporte" })).toBeVisible();
    });

    test("prévia calcula igual ao PDF (R$ 100 mil, 3% a.m. por 6 meses)", async ({ page }) => {
        await page.getByLabel("Valor do aporte").fill("100000");
        await page.getByLabel("Valor do aporte").blur();
        const dialogo = page.getByRole("dialog", { name: "Novo aporte" });
        await expect(dialogo).toContainText("R$ 3.000,00"); // remuneração mensal
        await expect(dialogo).toContainText("R$ 18.000,00"); // remuneração no ciclo
        await expect(dialogo).toContainText("R$ 118.000,00"); // total no vencimento
    });

    test("cadastra, mostra na tabela e mantém após recarregar", async ({ page }) => {
        await page.getByLabel("Valor do aporte").fill("5432");
        await page.getByLabel("Valor do aporte").blur();
        await page.getByRole("button", { name: "Cadastrar aporte" }).click();
        await expect(page.getByRole("dialog", { name: "Novo aporte" })).toBeHidden();
        const tabela = page.getByRole("region", { name: "Aportes cadastrados" });
        await expect(tabela).toContainText("R$ 5.432,00");
        await page.reload();
        await irPara(page, "Meus investimentos");
        await expect(page.getByRole("region", { name: "Aportes cadastrados" })).toContainText("R$ 5.432,00");
    });

    test("diálogo cabe na tela sem rolagem lateral", async ({ page }, info) => {
        const dialogo = page.getByRole("dialog", { name: "Novo aporte" });
        const box = (await dialogo.boundingBox())!;
        const vw = page.viewportSize()!.width;
        expect(box.x, "borda esquerda").toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, "borda direita").toBeLessThanOrEqual(vw);
        const conteudo = dialogo.locator(".p-dialog-content");
        const lateral = await conteudo.evaluate((c) => c.scrollWidth - c.clientWidth);
        expect(lateral, "rolagem lateral dentro do diálogo").toBeLessThanOrEqual(1);
        await page.screenshot({ path: `test-results/telas/${info.project.name}/dialogo-aporte.png` });
    });

    test("campos com erro avisam o leitor de tela", async ({ page }) => {
        await page.getByRole("button", { name: "Cadastrar aporte" }).click();
        for (const id of ["ap-valor"]) {
            await expect(page.locator(`#${id}`), id).toHaveAttribute("aria-invalid", "true");
            await expect(page.locator(`#${id}`), id).toHaveAttribute("aria-describedby", `${id}-erro`);
        }
    });

    test("acessibilidade do diálogo (axe-core)", async ({ page }) => {
        const r = await new AxeBuilder({ page }).include(".p-dialog").withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
        expect(r.violations.map((v) => `[${v.impact}] ${v.id}: ${v.help} — ${v.nodes.length}×`)).toEqual([]);
    });
});

test.describe("Atalho “Novo aporte” da barra superior", () => {
    test("leva ao cadastro e não reabre ao voltar para a página", async ({ page }) => {
        await page.goto("/");
        await page.getByRole("button", { name: "Novo aporte" }).first().click();
        await expect(page.getByRole("dialog", { name: "Novo aporte" })).toBeVisible();
        await expect(page.getByRole("heading", { level: 1 })).toHaveText("Meus investimentos");
        await page.keyboard.press("Escape");
        await irPara(page, "Simulador");
        await irPara(page, "Meus investimentos");
        await page.waitForTimeout(400);
        await expect(page.getByRole("dialog", { name: "Novo aporte" })).toBeHidden();
    });
});
