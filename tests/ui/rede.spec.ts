import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { abrirPagina, alvosPequenos, elementosForaDaTela, textosCortados } from "./helpers";
import { estadoDe } from "./personas";

/** Rede completa (admin): o mesmo organograma da Minha equipe, com a ELEV no topo (Ana → Bruno → Carla e os investidores). */
test.describe("Rede completa (admin)", () => {
    test.use({ storageState: estadoDe("admin") });

    test("árvore como a do usuário: ELEV no topo, cada um embaixo de quem o indicou; nome abre os números; busca acha investidor", async ({ page }, info) => {
        await abrirPagina(page, "Rede completa");
        const arvore = page.getByRole("tree", { name: "Rede completa" });
        // o mesmo organograma da Minha equipe, com a ELEV como raiz
        await expect(page.locator(".elev-org.tem-raiz .elev-rede-raiz")).toContainText("ELEV");
        await page.getByRole("button", { name: "Expandir tudo" }).click();

        // cada investidor dentro do ramo de quem o indicou, com o que investiu
        for (const [consultor, investidor] of [
            ["Ana Albuquerque", "Iara Investidora"],
            ["Bruno Barreto", "Ivo Investidor"],
            ["Carla Campos", "Igor Investidor"],
        ]) {
            const item = arvore.locator("li[role=treeitem]", { has: page.locator(":scope > .elev-no", { hasText: investidor }) });
            await expect(item.locator(":scope > .elev-no")).toContainText("investidos");
            // o item logo acima (li > ul > li) é quem o indicou
            await expect(item.locator("xpath=../..").locator(":scope > .elev-no")).toContainText(consultor);
        }
        // folhas (quem não indicou ninguém): no organograma não sobra espaço vazio no lugar do botão (no celular, como na Minha equipe, fica o marcador)
        if (info.project.name !== "celular") {
            const folhas = await page.locator(".elev-no .elev-no-folha").evaluateAll((els) => els.map((e) => getComputedStyle(e).display));
            expect(folhas.every((d) => d === "none")).toBe(true);
        }

        // o nome escolhe a pessoa do painel de números
        await arvore.getByRole("button", { name: "Bruno Barreto", exact: true }).click();
        await expect(arvore.getByRole("button", { name: "Bruno Barreto", exact: true })).toHaveAttribute("aria-pressed", "true");
        await expect(page.getByRole("heading", { name: "Bruno Barreto" })).toBeVisible();

        await page.getByLabel("Buscar pessoa da rede por nome").fill("igor");
        await expect(arvore.getByRole("treeitem").filter({ hasText: "Igor Investidor" })).toHaveCount(4); // Ana › Bruno › Carla › Igor
        await expect(arvore).not.toContainText("Iara Investidora");

        await page.getByLabel("Buscar pessoa da rede por nome").fill("");
        await page.screenshot({ path: `test-results/telas/${info.project.name}/admin-rede.png`, fullPage: true });
        expect(await elementosForaDaTela(page), "elementos que passam da borda direita").toEqual([]);
        expect(await textosCortados(page), "textos escondidos por falta de espaço").toEqual([]);
        if (info.project.name !== "desktop") expect(await alvosPequenos(page), "botões/campos pequenos demais para o dedo").toEqual([]);
        const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
        expect(r.violations.map((v) => `[${v.impact}] ${v.id}: ${v.help} — ${v.nodes.length}× (ex.: ${v.nodes[0]?.target.join(" ")})`)).toEqual([]);
    });
});
