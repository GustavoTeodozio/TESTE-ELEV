import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { abrirPagina, irPara } from "./helpers";
import { estadoDe } from "./personas";

// aporte do investidor Igor (quem indica também investe: perfil único)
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
        // quem indicou Igor aparece na prévia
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

    test("a partir de R$ 20.000,00 aparece o aviso de compliance; abaixo, não", async ({ page }) => {
        const aviso = cartao(page).getByText("passam pela análise de compliance");
        await page.getByLabel("Valor do aporte").fill("19999");
        await page.getByLabel("Valor do aporte").blur();
        await expect(aviso).toHaveCount(0);
        await page.getByLabel("Valor do aporte").fill("20000");
        await page.getByLabel("Valor do aporte").blur();
        await expect(aviso).toBeVisible();
        await expect(aviso).toContainText("Aportes a partir de R$ 20.000,00");
        await cartao(page).getByRole("button", { name: "R$ 50.000" }).click();
        await expect(aviso).toBeVisible();
        await page.screenshot({ path: "test-results/aviso-compliance.png" });
    });

    test("atalhos de valor preenchem o campo", async ({ page }) => {
        await cartao(page).getByRole("button", { name: "R$ 10.000" }).click();
        await expect(cartao(page).getByRole("button", { name: "R$ 10.000" })).toHaveAttribute("aria-pressed", "true");
        await expect(page.getByLabel("Valor do aporte")).toHaveValue(/R\$\s10\.000,00/);
        await expect(cartao(page)).toContainText("R$ 300,00");
    });

    test("o investidor não tem o mínimo de R$ 1,00 do admin: R$ 1,00 não é aceito", async ({ page }) => {
        await expect(cartao(page)).toContainText("Mínimo de R$ 1.000,00");
        let enviou = false;
        await page.route("**/api/aportes", (rota) => (rota.request().method() === "POST" ? ((enviou = true), rota.abort()) : rota.fallback()));
        await page.getByLabel("Valor do aporte").fill("1");
        await page.getByLabel("Valor do aporte").blur();
        await page.getByRole("button", { name: "Confirmar aporte" }).click();
        await expect(page.getByText("O aporte mínimo é de R$ 1.000,00.")).toBeVisible();
        expect(enviou).toBe(false);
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
        test("o botão verde leva ao Novo aporte e o admin investe com a própria conta", async ({ page }) => {
            // a área do investidor do admin pede só os aportes dele
            const lista = page.waitForRequest((r) => r.method() === "GET" && r.url().includes("/api/aportes?meus=1"));
            await page.goto("/");
            await lista;
            await page.getByRole("button", { name: "Invista aqui" }).first().click();
            await expect(page.getByRole("heading", { level: 1 })).toHaveText("Meus investimentos");
            await expect(page.getByLabel("Valor do aporte")).toBeFocused();
            await expect(page.getByRole("note")).toContainText("só os aportes da sua própria conta");
            // admin sem aportes próprios: a tabela de contratos fica vazia, sem os aportes dos investidores
            const contratos = page.getByRole("region", { name: "Tabela de contratos" });
            await expect(contratos).toContainText("Nenhum contrato ainda");
            // o pedido vai com paraMim; respondido aqui para não deixar o aporte no banco dos outros testes
            let corpo: Record<string, unknown> | null = null;
            await page.route("**/api/aportes", async (rota) => {
                if (rota.request().method() !== "POST") return rota.fallback();
                corpo = rota.request().postDataJSON() as Record<string, unknown>;
                await rota.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ id: "aporte-do-admin" }) });
            });
            await page.getByRole("button", { name: /R\$\s*5\.000/ }).click();
            await page.getByRole("button", { name: "Confirmar aporte" }).click();
            await expect(page.getByRole("status").filter({ hasText: "registrado" })).toContainText("Aporte de R$");
            expect(corpo).toMatchObject({ valorCentavos: 5_000_00, paraMim: true });
        });

        test("só o admin, na própria conta, pode testar com R$ 1,00 (abaixo disso, não)", async ({ page }) => {
            await abrirPagina(page, "Meus investimentos");
            const novo = page.getByRole("region", { name: "Novo aporte" });
            await expect(novo).toContainText("Mínimo de R$ 1,00");
            let corpo: Record<string, unknown> | null = null;
            await page.route("**/api/aportes", async (rota) => {
                if (rota.request().method() !== "POST") return rota.fallback();
                corpo = rota.request().postDataJSON() as Record<string, unknown>;
                await rota.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ id: "aporte-de-teste" }) });
            });
            const campo = page.getByLabel("Valor do aporte");
            await campo.click();
            await campo.pressSequentially("0,5");
            await expect(campo).toHaveValue(/R\$\s0,5/);
            await campo.blur();
            await page.getByRole("button", { name: "Confirmar aporte" }).click();
            await expect(page.getByText("O aporte mínimo é de R$ 1,00.")).toBeVisible();
            expect(corpo).toBeNull();
            await campo.fill("1");
            await campo.blur();
            await page.getByRole("button", { name: "Confirmar aporte" }).click();
            await expect(page.getByRole("status").filter({ hasText: "registrado" })).toContainText("R$ 1,00");
            expect(corpo).toMatchObject({ valorCentavos: 1_00, paraMim: true });
        });
    });
});
