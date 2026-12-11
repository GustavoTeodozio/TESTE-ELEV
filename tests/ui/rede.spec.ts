import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { abrirPagina, alvosPequenos, elementosForaDaTela, textosCortados } from "./helpers";
import { estadoDe } from "./personas";

/** Rede completa (admin): Ana → Bruno → Carla, com os investidores de cada um na árvore. */
test.describe("Rede completa (admin)", () => {
    test.use({ storageState: estadoDe("admin") });

    test("investidores aparecem embaixo do consultor; busca acha investidor; sem ponto solto", async ({ page }, info) => {
        await abrirPagina(page, "Rede completa");
        const arvore = page.getByRole("tree", { name: "Rede completa" });
        await page.getByRole("button", { name: "Expandir tudo" }).click();

        // cada investidor dentro do ramo do seu consultor captador
        for (const [consultor, investidor] of [
            ["Ana Albuquerque", "Iara Investidora"],
            ["Bruno Barreto", "Ivo Investidor"],
            ["Carla Campos", "Igor Investidor"],
        ]) {
            const item = arvore.locator("li[role=treeitem]", { has: page.locator(":scope > .elev-rede-investidor", { hasText: investidor }) });
            await expect(item).toContainText("Investidor · R$");
            // o item logo acima (li > ul > li) é o consultor captador
            await expect(item.locator("xpath=../..").locator(":scope > .elev-rede-item")).toContainText(consultor);
        }
        // Carla não indicou consultores: o espaço do botão fica, sem o ponto
        const pontos = await page.locator(".elev-rede-item .elev-no-folha").evaluateAll((els) => els.map((e) => getComputedStyle(e, "::before").content));
        expect(pontos.every((c) => c === "none" || c === "normal")).toBe(true);

        await page.getByLabel("Buscar consultor ou investidor por nome").fill("igor");
        await expect(arvore.getByRole("treeitem").filter({ hasText: "Igor Investidor" })).toHaveCount(4); // Ana › Bruno › Carla › Igor
        await expect(arvore).not.toContainText("Iara Investidora");

        await page.getByLabel("Buscar consultor ou investidor por nome").fill("");
        await page.screenshot({ path: `test-results/telas/${info.project.name}/admin-rede.png`, fullPage: true });
        expect(await elementosForaDaTela(page), "elementos que passam da borda direita").toEqual([]);
        expect(await textosCortados(page), "textos escondidos por falta de espaço").toEqual([]);
        if (info.project.name !== "desktop") expect(await alvosPequenos(page), "botões/campos pequenos demais para o dedo").toEqual([]);
        const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
        expect(r.violations.map((v) => `[${v.impact}] ${v.id}: ${v.help} — ${v.nodes.length}× (ex.: ${v.nodes[0]?.target.join(" ")})`)).toEqual([]);
    });
});
