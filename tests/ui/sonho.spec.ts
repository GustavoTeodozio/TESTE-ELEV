import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { abrirPagina } from "./helpers";
import { estadoDe } from "./personas";

/** "Seu sonho está chegando": qual é o sonho, quanto custa, e a barra com quanto já foi aportado. */
const foto = async (page: Page, nome: string) => {
    if (!process.env.FOTOS) return;
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${process.env.FOTOS}/sonho-${test.info().project.name}-${nome}.png` });
};
const axe = async (page: Page) => (await new AxeBuilder({ page }).include(".elev-sonho").analyze()).violations.map((v) => v.id);
const barra = (page: Page) => page.getByRole("progressbar", { name: "Progresso do seu sonho" });
const responder = async (page: Page, sonho: string, valor: string) => {
    await page.getByRole("button", { name: sonho }).click();
    const campo = page.locator("#sonho-valor");
    await expect(campo).toBeFocused();
    await campo.press("Control+a");
    await campo.pressSequentially(valor);
    await page.getByRole("button", { name: "Salvar" }).click();
};

test.describe("Sonho", () => {
    test("diz o sonho e o valor, a barra mostra o aportado e dá para mudar", async ({ page }) => {
        const aportadoCentavos = 5_000_00;
        await page.route("**/api/conta/sonho", (r) => {
            if (r.request().method() === "GET") return r.fulfill({ json: { sonho: null, valorCentavos: null, aportadoCentavos, pct: 0 } });
            const { sonho, valorCentavos } = r.request().postDataJSON();
            return r.fulfill({ json: { sonho, valorCentavos, aportadoCentavos, pct: (aportadoCentavos / valorCentavos) * 100 } });
        });
        await abrirPagina(page, "Visão geral");
        await expect(page.getByText("Seu sonho está chegando.")).toBeVisible();
        const opcoes = page.getByRole("group", { name: "Qual é o seu sonho?" }).getByRole("button");
        await expect(opcoes).toHaveText(["Um carro", "Uma moto", "Um imóvel", "Aumentar o patrimônio"]);
        await expect(barra(page)).toHaveCount(0);
        await opcoes.filter({ hasText: "Um carro" }).click();
        await page.getByRole("button", { name: "Salvar" }).click();
        await expect(page.getByRole("alert")).toHaveText("Informe o valor do seu sonho.");
        expect(await axe(page)).toEqual([]);
        await foto(page, "pergunta");
        await responder(page, "Um carro", "100000");
        await expect(barra(page)).toHaveAttribute("aria-valuenow", "5");
        await expect(page.locator(".elev-sonho")).toContainText(/Um carro · R\$\s5\.000,00 aportados de R\$\s100\.000,00/);
        await page.waitForTimeout(1300); // a barra termina de encher
        expect(await axe(page)).toEqual([]);
        await foto(page, "5");
        await page.getByRole("button", { name: "Mudar sonho" }).click();
        await page.getByRole("button", { name: "Cancelar" }).click();
        await expect(page.getByRole("button", { name: "Mudar sonho" })).toBeFocused();
        await page.getByRole("button", { name: "Mudar sonho" }).click();
        await responder(page, "Uma moto", "25000");
        await expect(barra(page)).toHaveAttribute("aria-valuenow", "20");
    });

    for (const pct of [0.2, 90, 100])
        test(`barra em ${pct}%`, async ({ page }) => {
            await page.route("**/api/conta/sonho", (r) => r.fulfill({ json: { sonho: "imovel", valorCentavos: 500_000_00, aportadoCentavos: pct * 5_000_00, pct } }));
            await abrirPagina(page, "Visão geral");
            await expect(barra(page)).toContainText(`${String(pct).replace(".", ",")}%`);
            await foto(page, String(pct));
        });

    test.describe("de verdade", () => {
        test.use({ storageState: estadoDe("usuarioSaque") });
        test("fica guardado na conta e usa os aportes dela", async ({ page }, info) => {
            test.skip(info.project.name !== "desktop", "muda a conta compartilhada: roda uma vez");
            const { itens } = (await (await page.request.get("/api/aportes")).json()) as { itens: { status: string; principalCentavos: number }[] };
            const total = itens.filter((a) => a.status === "ativo").reduce((s, a) => s + a.principalCentavos, 0);
            expect(total).toBeGreaterThan(0);
            await abrirPagina(page, "Visão geral");
            await responder(page, "Um imóvel", String((total / 100) * 4));
            await expect(barra(page)).toHaveAttribute("aria-valuenow", "25");
            await page.reload();
            await expect(barra(page)).toHaveAttribute("aria-valuenow", "25");
        });
    });
});
