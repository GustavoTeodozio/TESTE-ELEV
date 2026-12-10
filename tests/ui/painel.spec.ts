import { expect, test } from "@playwright/test";
import { abrirPagina } from "./helpers";
import { estadoDe } from "./personas";

/** Painel do investidor: botões do topo, gráfico com os aportes reais, lotes da carteira e premiações. */
test.describe("Painel do investidor (Igor)", () => {
    test.use({ storageState: estadoDe("usuario") });

    test("“Saque agora” avisa que estará disponível em breve", async ({ page }) => {
        await abrirPagina(page, "Visão geral");
        await expect(page.getByRole("button", { name: "Invista aqui" })).toBeVisible();
        await expect(page.getByRole("button", { name: "Exportar" })).toHaveCount(0);
        await expect(page.getByRole("button", { name: "Novo aporte" })).toHaveCount(0);
        await page.getByRole("button", { name: "Saque agora" }).click();
        const aviso = page.getByRole("dialog", { name: "Saque em breve" });
        await expect(aviso).toContainText("disponível em breve");
        await aviso.getByRole("button", { name: "Entendi" }).click();
        await expect(aviso).toBeHidden();
    });

    test("“Depósito” ao lado do saque abre as instruções e leva ao registro do aporte", async ({ page }) => {
        await abrirPagina(page, "Visão geral");
        await page.getByRole("button", { name: "Depósito" }).click();
        const dialogo = page.getByRole("dialog", { name: "Depósito" });
        await expect(dialogo).toContainText("dados para depósito");
        await dialogo.getByRole("button", { name: "Registrar aporte" }).click();
        await expect(page.getByRole("dialog", { name: "Invista aqui" })).toBeVisible();
    });

    test("calendário mostra um mês só: o do aporte mais recente, com o resumo dele", async ({ page }) => {
        await abrirPagina(page, "Visão geral");
        // os aportes de Igor são de dezembro de 2026
        await expect(page.getByLabel("Mês exibido")).toHaveValue("dezembro de 2026");
        const cartao = page.locator("section.elev-card", { hasText: "Evolução patrimonial" });
        await expect(cartao.locator(".elev-resumo-mes")).toContainText("aportado no mês");
        await expect(page.getByLabel("Mês exibido")).not.toHaveValue(/ - /);
    });

    test("gráfico usa os aportes da conta, subindo 3% a.m. até o vencimento", async ({ page }) => {
        await abrirPagina(page, "Visão geral");
        const cartao = page.locator("section.elev-card", { hasText: "Evolução patrimonial" });
        await expect(cartao).toContainText("aportados");
        await expect(cartao).toContainText("3% ao mês em juros simples");
        // o rótulo do gráfico lista os meses; os futuros aparecem como projeção, e nenhum mês cai
        const rotulo = (await cartao.locator("canvas").getAttribute("aria-label")) ?? "";
        expect(rotulo).toContain("(projeção)");
        const valores = [...rotulo.matchAll(/R\$\s?([\d.]+,\d{2})/g)].map((m) => Number(m[1]!.replace(/\./g, "").replace(",", ".")));
        expect(valores.length).toBeGreaterThan(12);
        for (let i = 1; i < valores.length; i++) expect(valores[i]!, `mês ${i}`).toBeGreaterThanOrEqual(valores[i - 1]!);
    });

    test("alocação em lotes da carteira de crowdfunding", async ({ page }) => {
        await abrirPagina(page, "Visão geral");
        const cartao = page.locator("section.elev-card", { hasText: "Alocação da carteira" });
        await expect(cartao).toContainText("Crowdfunding");
        await expect(cartao).not.toContainText("operações compartilhadas");
        for (const lote of ["LOTE AU 1226", "LOTE AUTO 1226", "LOTE MOBI 1226", "LOTE IMB 1226"]) await expect(cartao).toContainText(lote);
        await expect(cartao).not.toContainText("Veículos em operação");
    });

    test("premiações bloqueadas, com cadeado e “Em breve”; o clique não navega", async ({ page }) => {
        await abrirPagina(page, "Visão geral");
        const cartao = page.locator("section.elev-card", { hasText: "Premiações" });
        for (const premio of ["Cruzeiro", "Celular"]) {
            const botao = cartao.getByRole("button", { name: new RegExp(premio) });
            await expect(botao).toContainText("Em breve");
            await expect(botao.locator(".pi-lock")).toHaveCount(1);
        }
        await cartao.getByRole("button", { name: /Cruzeiro/ }).click();
        await expect(page.getByRole("heading", { level: 1 })).toHaveText("Visão geral");
    });
});

test.describe("Simulador", () => {
    test.use({ storageState: estadoDe("usuario") });

    test("sem atalho de R$ 500, mínimo de R$ 1.000, 3% fixo e 12 meses", async ({ page }) => {
        await abrirPagina(page, "Simulador");
        const cartao = page.locator("section.elev-card", { hasText: "Simulador de investimento" });
        await expect(cartao.getByRole("button", { name: "R$ 500" })).toHaveCount(0);
        await expect(cartao.getByRole("button", { name: "R$ 1.000" })).toBeVisible();
        await expect(cartao).toContainText("3% ao mês (fixa)");
        await expect(cartao).toContainText("12 meses (fixo)");
        // rentabilidade não é editável: o único campo é o valor
        await expect(cartao.getByRole("spinbutton")).toHaveCount(1);
        await cartao.getByRole("button", { name: "R$ 10.000" }).click();
        await expect(cartao).toContainText("R$ 13.600,00"); // 10.000 + 12 × 300
        await page.getByLabel("Valor do aporte").fill("500");
        await page.getByLabel("Valor do aporte").blur();
        await expect(cartao).toContainText("O aporte mínimo é de R$ 1.000,00.");
        await expect(page.getByLabel("Valor do aporte")).toHaveAttribute("aria-invalid", "true");
    });
});

test.describe("Minha equipe: comissões como fatia do rendimento", () => {
    test.use({ storageState: estadoDe("consultor") });

    test("Ana vê 10% do rendimento no aporte de Igor (2º ascendente)", async ({ page }) => {
        await page.goto("/equipe");
        const tabela = page.getByRole("region", { name: "Comissões simuladas" });
        await expect(tabela).toContainText("12 × R$ 300,00 (10% do rendimento)");
        await expect(tabela).not.toContainText("a.m.)");
    });
});
