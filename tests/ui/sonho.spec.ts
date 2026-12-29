import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { abrirPagina } from "./helpers";
import { estadoDe } from "./personas";

/** "Seu sonho está chegando": a pergunta do sonho e a barra, que cresce com as indicações. */
const foto = async (page: Page, nome: string) => {
    if (!process.env.FOTOS) return;
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${process.env.FOTOS}/sonho-${test.info().project.name}-${nome}.png` });
};
const axe = async (page: Page) => (await new AxeBuilder({ page }).include(".elev-sonho").analyze()).violations.map((v) => v.id);
const barra = (page: Page) => page.getByRole("progressbar", { name: "Progresso do seu sonho" });

test.describe("Sonho", () => {
    test("pergunta, escolhe, a barra aparece e dá para trocar", async ({ page }) => {
        const metas: Record<string, number> = { carro: 20, moto: 10 };
        await page.route("**/api/conta/sonho", (r) => {
            if (r.request().method() === "GET") return r.fulfill({ json: { sonho: null, indicados: 0, meta: 0, pct: 0 } });
            const { sonho } = r.request().postDataJSON();
            return r.fulfill({ json: { sonho, indicados: 3, meta: metas[sonho], pct: (3 / metas[sonho]!) * 100 } });
        });
        await abrirPagina(page, "Visão geral");
        await expect(page.getByText("Seu sonho está chegando.")).toBeVisible();
        const opcoes = page.getByRole("group", { name: "Qual é o seu sonho?" }).getByRole("button");
        await expect(opcoes).toHaveText(["Um carro", "Uma moto", "Um imóvel", "Aumentar o patrimônio"]);
        await expect(barra(page)).toHaveCount(0);
        expect(await axe(page)).toEqual([]);
        await foto(page, "pergunta");
        await opcoes.filter({ hasText: "Um carro" }).click();
        await expect(barra(page)).toHaveAttribute("aria-valuenow", "15");
        await expect(page.getByText("3 de 20 pessoas indicadas.")).toBeVisible();
        await page.getByRole("button", { name: "Trocar sonho" }).click();
        await page.getByRole("button", { name: "Uma moto" }).click();
        await expect(barra(page)).toHaveAttribute("aria-valuenow", "30");
        await page.waitForTimeout(1300); // a barra termina de encher
        expect(await axe(page)).toEqual([]);
        await foto(page, "30");
    });

    for (const [pct, indicados] of [[90, 9], [100, 12]] as const)
        test(`barra em ${pct}%`, async ({ page }) => {
            await page.route("**/api/conta/sonho", (r) => r.fulfill({ json: { sonho: "moto", indicados, meta: 10, pct } }));
            await abrirPagina(page, "Visão geral");
            await expect(barra(page)).toContainText(`${pct}%`);
            await expect(page.getByText(pct === 100 ? "Meta alcançada: 12 pessoas indicadas." : "9 de 10 pessoas indicadas.")).toBeVisible();
            await foto(page, String(pct));
        });

    test.describe("resposta de verdade", () => {
        test.use({ storageState: estadoDe("usuario") });
        test("fica guardada na conta depois de recarregar", async ({ page }, info) => {
            test.skip(info.project.name !== "desktop", "muda a conta compartilhada: roda uma vez");
            await abrirPagina(page, "Visão geral");
            await page.getByRole("button", { name: "Um imóvel" }).click();
            await expect(barra(page)).toBeVisible();
            await page.reload();
            await expect(barra(page)).toHaveAttribute("aria-valuenow", "0");
            await expect(page.locator(".elev-sonho")).toContainText("Um imóvel");
        });
    });
});
