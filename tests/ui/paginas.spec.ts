import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { abrirPagina, alvosPequenos, elementosForaDaTela, irPara, menu, PAGINAS, textosCortados } from "./helpers";

for (const p of PAGINAS) {
    test.describe(`Página: ${p.menu}`, () => {
        test("sem erros no console", async ({ page }) => {
            const erros: string[] = [];
            page.on("console", (m) => m.type() === "error" && erros.push(m.text()));
            page.on("pageerror", (e) => erros.push(e.message));
            await abrirPagina(page, p.menu);
            expect(erros, "erros de JavaScript/React no console").toEqual([]);
        });

        test("sem rolagem lateral nem elementos saindo da tela", async ({ page }, info) => {
            await abrirPagina(page, p.menu);
            await page.screenshot({ path: `test-results/telas/${info.project.name}/${p.id}.png`, fullPage: true });
            const fora = await elementosForaDaTela(page);
            expect(fora, "elementos que passam da borda direita").toEqual([]);
        });

        test("sem texto cortado", async ({ page }) => {
            await abrirPagina(page, p.menu);
            expect(await textosCortados(page), "textos escondidos por falta de espaço").toEqual([]);
        });

        test("acessibilidade (WCAG 2.2 AA, axe-core)", async ({ page }) => {
            await abrirPagina(page, p.menu);
            const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
            const resumo = r.violations.map((v) => `[${v.impact}] ${v.id}: ${v.help} — ${v.nodes.length}× (ex.: ${v.nodes[0]?.target.join(" ")})`);
            expect(resumo, "violações de acessibilidade").toEqual([]);
        });

        test("alvos de toque ≥ 44px (celular/tablet)", async ({ page }, info) => {
            test.skip(info.project.name === "desktop", "só vale para telas de toque");
            await abrirPagina(page, p.menu);
            expect(await alvosPequenos(page), "botões/campos pequenos demais para o dedo").toEqual([]);
        });
    });
}

test.describe("Navegação", () => {
    test("item ativo do menu acompanha a página", async ({ page }) => {
        await page.goto("/");
        await menu(page).waitFor(); // o menu só aparece depois de carregar a sessão
        for (const p of PAGINAS) {
            const btn = menu(page).getByRole("button", { name: p.menu, exact: true });
            const naBarra = await btn.isVisible();
            await irPara(page, p.menu);
            await expect(page.getByRole("heading", { level: 1 })).toHaveText(p.menu);
            if (naBarra) {
                await expect(btn).toHaveAttribute("aria-current", "page");
                await expect(menu(page).locator("[aria-current=page]")).toHaveCount(1);
            } else {
                // página da folha "Mais": a aba "Mais" fica destacada e nenhuma outra aba é a atual
                await expect(menu(page).getByRole("button", { name: "Mais", exact: true })).toHaveClass(/is-active/);
                await expect(menu(page).locator("[aria-current=page]")).toHaveCount(0);
            }
        }
    });

    test("foco do teclado é sempre visível", async ({ page }, info) => {
        test.skip(info.project.name !== "desktop", "teclado só no desktop");
        await page.goto("/");
        const semFoco: string[] = [];
        for (let i = 0; i < 20; i++) {
            await page.keyboard.press("Tab");
            const r = await page.evaluate(() => {
                const el = document.activeElement as HTMLElement | null;
                if (!el || el === document.body) return null;
                const cs = getComputedStyle(el);
                const visivel = (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0) || cs.boxShadow !== "none";
                return { visivel, nome: el.getAttribute("aria-label") || el.textContent?.trim().slice(0, 30) || el.tagName };
            });
            if (r && !r.visivel) semFoco.push(r.nome);
        }
        expect(Array.from(new Set(semFoco)), "elementos sem indicação de foco").toEqual([]);
    });

    test("botões de ação fazem alguma coisa", async ({ page }) => {
        await page.goto("/");
        const mortos: string[] = [];
        const h1 = page.getByRole("heading", { level: 1 });
        const overlays = page.locator(".p-dialog, .p-overlaypanel, .p-menu, .p-tieredmenu, .p-toast-message, .p-sidebar, .p-confirm-popup");
        for (const nome of ["Invista aqui", "Saque agora", "Configurações", "Notificações, 1 nova", "Mais opções"]) {
            await page.goto("/");
            const btn = page.getByRole("button", { name: nome }).first();
            if (!(await btn.isVisible())) continue;
            const titulo = await h1.textContent();
            const download = page.waitForEvent("download", { timeout: 800 }).catch(() => null);
            await btn.click();
            const mudou = (await download) !== null || (await overlays.count()) > 0 || (await h1.textContent()) !== titulo;
            if (!mudou) mortos.push(nome);
        }
        expect(mortos, "botões que não respondem ao clique").toEqual([]);
    });

    test("celular: barra de abas no rodapé, sem cobrir o conteúdo", async ({ page }, info) => {
        test.skip(info.project.name !== "celular", "só no celular");
        await page.goto("/");
        await page.screenshot({ path: `test-results/telas/celular/barra-abas.png` });
        const barra = menu(page);
        const box = (await barra.boundingBox())!;
        const vh = page.viewportSize()!.height;
        expect(Math.round(box.y + box.height), "presa na base da tela").toBe(vh);
        expect(await barra.getByRole("button").count(), "no máximo 5 abas").toBeLessThanOrEqual(5);
        // rola até o fim: o último elemento (aviso legal) precisa ficar acima da barra
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        const legal = (await page.locator(".elev-legal").boundingBox())!;
        expect(legal.y + legal.height, "aviso legal escondido atrás da barra").toBeLessThanOrEqual(box.y);
        // folha "Mais": abre, navega e fecha
        await barra.getByRole("button", { name: "Mais", exact: true }).click();
        const folha = page.getByRole("dialog", { name: "Mais opções" });
        await expect(folha).toBeVisible();
        await page.waitForTimeout(500); // fim da animação de subida
        await page.screenshot({ path: `test-results/telas/celular/folha-mais.png` });
        await folha.getByRole("button", { name: "Simulador", exact: true }).click();
        await expect(folha).toBeHidden();
        await expect(page.getByRole("heading", { level: 1 })).toHaveText("Simulador");
    });
});

test.describe("Seletor de período", () => {
    test.beforeEach(async ({ page }) => {
        await page.goto("/");
    });
    test("visão geral e rentabilidade não têm o seletor de 3/6 meses", async ({ page }) => {
        for (const nome of ["Visão geral", "Rentabilidade"]) {
            await irPara(page, nome);
            await expect(page.getByRole("heading", { level: 1 })).toHaveText(nome);
            await expect(page.getByText("3 meses", { exact: true }), nome).toHaveCount(0);
            await expect(page.getByRole("group", { name: "Período" }), nome).toHaveCount(0);
        }
    });
});
