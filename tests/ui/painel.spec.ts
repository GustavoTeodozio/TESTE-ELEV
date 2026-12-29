import { expect, test } from "@playwright/test";
import { abrirPagina } from "./helpers";
import { estadoDe } from "./personas";

/** Painel do investidor: botões do topo, gráfico com os aportes reais, lotes da carteira e premiações. */
test.describe("Painel do investidor (Igor)", () => {
    test.use({ storageState: estadoDe("usuario") });

    test("“Saque agora” abre a tela de saque; sem rendimento creditado não há o que sacar", async ({ page }) => {
        await abrirPagina(page, "Visão geral");
        await expect(page.getByRole("button", { name: "Invista aqui" })).toBeVisible();
        await expect(page.getByRole("button", { name: "Exportar" })).toHaveCount(0);
        await expect(page.getByRole("button", { name: "Novo aporte" })).toHaveCount(0);
        await page.getByRole("button", { name: "Saque agora" }).click();
        await expect(page.getByRole("heading", { level: 1, name: "Saque agora" })).toBeVisible();
        // o aporte de Igor (01/12/2026) ainda não creditou o primeiro rendimento
        await expect(page.locator(".elev-saque-disponivel")).toContainText("R$ 0,00");
        await expect(page.getByRole("button", { name: "Sacar tudo" })).toBeDisabled();
        await expect(page.getByRole("region", { name: "Tabela de pedidos de saque" })).toContainText("Nenhum pedido de saque ainda.");
    });

    test("alocação em lotes da carteira de crowdfunding", async ({ page }) => {
        await abrirPagina(page, "Visão geral");
        const cartao = page.locator("section.elev-card").filter({ has: page.getByRole("heading", { name: "Carteira", exact: true }) });
        await expect(cartao).toContainText("Crowdfunding");
        await expect(cartao).not.toContainText("operações compartilhadas");
        for (const lote of ["LOTE AU 1226", "LOTE AUTO 1226", "LOTE MOBI 1226", "LOTE IMB 1226"]) await expect(cartao).toContainText(lote);
        await expect(cartao).not.toContainText("Veículos em operação");
    });
});

/** Premiações ficam na tela de indicação (Meus licenciados), não na Visão geral. */
test.describe("Premiações (Ana)", () => {
    test.use({ storageState: estadoDe("consultor") });

    test("ficam em Meus licenciados, bloqueadas, com cadeado e selo “Em breve”; o clique não navega", async ({ page }) => {
        await abrirPagina(page, "Visão geral");
        await expect(page.locator("section.elev-card", { hasText: "Premiações" })).toHaveCount(0);
        await abrirPagina(page, "Meus licenciados");
        const cartao = page.locator("section.elev-card", { hasText: "Premiações" });
        for (const premio of ["Cruzeiro", "Celular"]) {
            const botao = cartao.getByRole("button", { name: new RegExp(premio) });
            await expect(botao).toContainText("Bloqueado");
            await expect(botao.locator(".pi-lock")).toHaveCount(1);
        }
        await cartao.getByRole("button", { name: /Cruzeiro/ }).click();
        await expect(page.getByRole("heading", { level: 1 })).toHaveText("Meus licenciados");
    });
});

test.describe("Simulador", () => {
    test.use({ storageState: estadoDe("usuario") });

    test("sem atalho de R$ 500, mínimo de R$ 1.000, 3% fixo e 12 meses", async ({ page }) => {
        await abrirPagina(page, "Simulador");
        const entrada = page.getByRole("region", { name: "Quanto você quer investir?" });
        const resultado = page.getByRole("region", { name: "Resultado da simulação" });
        await expect(entrada.getByRole("button", { name: "R$ 500" })).toHaveCount(0);
        await expect(entrada.getByRole("button", { name: "R$ 1.000" })).toBeVisible();
        await expect(entrada).toContainText("3% ao mês (fixo)");
        await expect(entrada).toContainText("12 meses");
        // rentabilidade não é editável: o único campo é o valor
        await expect(entrada.getByRole("spinbutton")).toHaveCount(1);
        await entrada.getByRole("button", { name: "R$ 5.000" }).click();
        await entrada.getByRole("button", { name: "R$ 10.000" }).click();
        await expect(resultado).toContainText("R$ 300,00"); // crédito mensal
        await expect(resultado).toContainText("R$ 13.600,00"); // 10.000 + 12 × 300
        await page.getByLabel("Valor do aporte").fill("500");
        await page.getByLabel("Valor do aporte").blur();
        await expect(entrada).toContainText("O aporte mínimo é de R$ 1.000,00.");
        await expect(page.getByLabel("Valor do aporte")).toHaveAttribute("aria-invalid", "true");
    });

    test("“Investir esse valor” leva ao Novo aporte com o valor preenchido", async ({ page }) => {
        await abrirPagina(page, "Simulador");
        await page.getByRole("button", { name: "R$ 50.000" }).click();
        await page.getByRole("button", { name: "Investir esse valor" }).click();
        await expect(page.getByRole("heading", { level: 1 })).toHaveText("Meus investimentos");
        await expect(page.getByLabel("Valor do aporte")).toHaveValue(/R\$\s50\.000,00/);
        await expect(page.getByLabel("Valor do aporte")).toBeFocused();
    });
});

test.describe("Extratos", () => {
    test.use({ storageState: estadoDe("usuario") });

    test("movimentações dos contratos, filtro por tipo e extrato em PDF", async ({ page }, info) => {
        await abrirPagina(page, "Extratos");
        const kpis = page.getByRole("region", { name: "Indicadores" });
        await expect(kpis).toContainText("Saldo disponível para saque");
        await expect(kpis).toContainText("nenhum pedido");
        const tabela = page.getByRole("region", { name: "Movimentações" });
        await expect(tabela).toContainText("Aporte — contrato de 12 meses");
        await expect(tabela).toContainText("em contrato");
        await page.getByRole("button", { name: "Saques" }).click();
        await expect(page.getByRole("button", { name: "Saques" })).toHaveAttribute("aria-pressed", "true");
        await expect(tabela).toContainText("Nenhum saque no período.");
        const download = page.waitForEvent("download");
        await page.getByRole("button", { name: "Baixar extrato (PDF)" }).click();
        const arquivo = await download;
        expect(arquivo.suggestedFilename()).toMatch(/^extrato-elev-\d{4}-\d{2}-\d{2}\.pdf$/);
        const conteudo = await (await import("node:fs/promises")).readFile((await arquivo.path())!);
        expect(conteudo.subarray(0, 8).toString("latin1")).toBe("%PDF-1.4");
        expect(conteudo.toString("latin1")).toContain("Extrato da conta");
        await page.screenshot({ path: `test-results/telas/${info.project.name}/extratos.png`, fullPage: true });
    });
});

test.describe("Meus licenciados: comissões como fatia do rendimento", () => {
    test.use({ storageState: estadoDe("consultor") });

    test("Ana vê 10% do rendimento no aporte de Igor (2º ascendente)", async ({ page }) => {
        await page.goto("/equipe");
        const tabela = page.getByRole("region", { name: "Comissões da rede" });
        await expect(tabela).toContainText("12 × R$ 300,00 (10% do rendimento)");
        await expect(tabela).not.toContainText("a.m.)");
    });
});
