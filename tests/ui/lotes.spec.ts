import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { abrirPagina, alvosPequenos, elementosForaDaTela, textosCortados } from "./helpers";
import { estadoDe } from "./personas";

/**
 * Lotes da carteira (tela 18). A demonstração abre AU 30%, AUTO 35%, MOBI 15% e IMB 20% no ciclo 12/2026.
 * O teste que muda dados usa o PRÓXIMO ciclo, que não altera a carteira vista pelo investidor.
 */

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const ciclo = (p: Page) => p.getByRole("region", { name: "Lotes do ciclo" });
const novo = (p: Page) => p.getByRole("region", { name: "Abrir lote" });

test.describe("Lotes da carteira (admin)", () => {
    test.use({ storageState: estadoDe("admin") });

    test("lista os lotes do ciclo com percentuais e soma 100%; layout e acessibilidade", async ({ page }, info) => {
        await abrirPagina(page, "Lotes da carteira");
        const kpis = page.getByRole("region", { name: "Indicadores dos lotes" });
        await expect(kpis).toContainText("100%");
        await expect(kpis).toContainText("fecha certinho");
        for (const [codigo, pct] of [["LOTE AU 1226", "30"], ["LOTE AUTO 1226", "35"], ["LOTE MOBI 1226", "15"], ["LOTE IMB 1226", "20"]]) {
            await expect(ciclo(page)).toContainText(codigo);
            await expect(page.getByLabel(`Percentual do ${codigo}`)).toHaveValue(pct);
        }
        await expect(ciclo(page).getByText("Soma: 100%")).toBeVisible();

        // soma errada não salva
        await page.getByLabel("Percentual do LOTE AU 1226").fill("40");
        await page.getByLabel("Percentual do LOTE AU 1226").blur();
        await expect(ciclo(page).getByText("Soma: 110%")).toBeVisible();
        await ciclo(page).getByRole("button", { name: "Salvar percentuais" }).click();
        await expect(ciclo(page).getByRole("status")).toContainText("A soma precisa dar 100% (está em 110%).");

        await page.screenshot({ path: `test-results/telas/${info.project.name}/admin-lotes.png`, fullPage: true });
        expect(await elementosForaDaTela(page), "elementos que passam da borda direita").toEqual([]);
        expect(await textosCortados(page), "textos escondidos por falta de espaço").toEqual([]);
        if (info.project.name !== "desktop") expect(await alvosPequenos(page), "botões/campos pequenos demais para o dedo").toEqual([]);
        const r = await new AxeBuilder({ page }).withTags(WCAG).analyze();
        expect(r.violations.map((v) => `[${v.impact}] ${v.id}: ${v.help} — ${v.nodes.length}× (ex.: ${v.nodes[0]?.target.join(" ")})`)).toEqual([]);
    });

    test("abre lotes no próximo ciclo, ajusta percentuais e fecha um lote", async ({ page }, info) => {
        test.skip(info.project.name !== "desktop", "muda os dados da API; roda uma vez só");
        await abrirPagina(page, "Lotes da carteira");
        const proximo = (await page.getByRole("region", { name: "Indicadores dos lotes" }).locator(".elev-kpi", { hasText: "Próximo ciclo" }).textContent())!.match(/\d{2}\/\d{4}/)![0];
        const sufixo = proximo.slice(0, 2) + proximo.slice(5, 7);

        await novo(page).getByLabel("Ciclo").fill("13/2026");
        await novo(page).getByRole("button", { name: "Criar lote" }).click();
        await expect(novo(page)).toContainText("Informe o ciclo no formato MM/AAAA.");

        await novo(page).getByLabel("Ciclo").fill(proximo.replace("/", ""));
        await expect(novo(page).getByLabel("Ciclo")).toHaveValue(proximo);
        await expect(novo(page).getByLabel("Código gerado")).toHaveValue(`LOTE AU ${sufixo}`);
        await novo(page).getByLabel("Descrição para o investidor").fill("Ouro do próximo ciclo.");
        await novo(page).getByRole("button", { name: "Criar lote" }).click();
        await expect(novo(page).getByRole("status")).toContainText(`LOTE AU ${sufixo} aberto com 0%`);
        await expect(ciclo(page)).toContainText(`LOTE AU ${sufixo}`);

        // segundo lote do mesmo ciclo; repetir o tipo é recusado
        await novo(page).getByRole("button", { name: "Criar lote" }).click();
        await expect(novo(page).getByRole("status")).toContainText(`Já existe o LOTE AU ${sufixo}`);
        await page.locator(".p-dropdown", { has: page.locator("#lote-tipo") }).click();
        await page.getByRole("option", { name: "Imóveis (IMB)" }).click();
        await novo(page).getByRole("button", { name: "Criar lote" }).click();
        await expect(ciclo(page)).toContainText(`LOTE IMB ${sufixo}`);

        await page.getByLabel(`Percentual do LOTE AU ${sufixo}`).fill("60");
        await page.getByLabel(`Percentual do LOTE IMB ${sufixo}`).fill("40");
        await page.getByLabel(`Percentual do LOTE IMB ${sufixo}`).blur();
        await ciclo(page).getByRole("button", { name: "Salvar percentuais" }).click();
        await expect(ciclo(page).getByRole("status")).toContainText("Percentuais salvos.");

        // fechar o de imóveis zera o percentual dele
        await ciclo(page).getByRole("button", { name: `Editar LOTE IMB ${sufixo}` }).click();
        const dialogo = page.getByRole("dialog", { name: `Editar LOTE IMB ${sufixo}` });
        await dialogo.locator(".p-dropdown", { has: page.locator("#lote-editar-status") }).click();
        await page.getByRole("option", { name: "Fechado" }).click();
        await expect(dialogo).toContainText("Fechar zera o percentual");
        await dialogo.getByRole("button", { name: "Salvar" }).click();
        await expect(dialogo).toBeHidden();
        await expect(page.getByLabel(`Percentual do LOTE IMB ${sufixo}`)).toBeDisabled();
        await expect(page.getByRole("region", { name: "Indicadores dos lotes" })).toContainText("faltam 40%");
    });
});

test.describe("Carteira do investidor", () => {
    test.use({ storageState: estadoDe("usuario") });

    test("mostra os lotes do ciclo vigente com os percentuais do admin", async ({ page }) => {
        await abrirPagina(page, "Visão geral");
        const cartao = page.locator("section.elev-card").filter({ has: page.getByRole("heading", { name: "Carteira", exact: true }) });
        await expect(cartao).toContainText("ciclo 12/2026");
        await expect(cartao).toContainText("35% da carteira");
        await expect(cartao).not.toContainText("Percentuais de exemplo");
    });
});
