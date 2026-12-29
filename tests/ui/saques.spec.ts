import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { abrirPagina, alvosPequenos, cadastrarChavePix, elementosForaDaTela, irPara, textosCortados } from "./helpers";
import { estadoDe, PERSONAS } from "./personas";

/**
 * Saques: o investidor pede em "Saque agora" (tela 11) e o admin paga ou recusa na fila "Saques" (tela 17).
 * Ivo tem R$ 3.600 de rendimento creditado (aporte antigo montado pela API de testes).
 */

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const semViolacoes = async (page: Page) => {
    const r = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(r.violations.map((v) => `[${v.impact}] ${v.id}: ${v.help} — ${v.nodes.length}× (ex.: ${v.nodes[0]?.target.join(" ")})`)).toEqual([]);
};
const conferirLayout = async (page: Page, nome: string, projeto: string) => {
    await page.screenshot({ path: `test-results/telas/${projeto}/${nome}.png`, fullPage: true });
    expect(await elementosForaDaTela(page), "elementos que passam da borda direita").toEqual([]);
    expect(await textosCortados(page), "textos escondidos por falta de espaço").toEqual([]);
    if (projeto !== "desktop") expect(await alvosPequenos(page), "botões/campos pequenos demais para o dedo").toEqual([]);
    await semViolacoes(page);
};
const abrirSaque = async (page: Page) => {
    await abrirPagina(page, "Meus investimentos");
    await page.getByRole("button", { name: "Saque agora" }).first().click();
    await expect(page.getByRole("heading", { level: 1, name: "Saque agora" })).toBeVisible();
    await expect(page).toHaveURL(/\/saque$/);
};

test.describe("Saque agora — admin vê a prévia", () => {
    test.use({ storageState: estadoDe("admin") });

    test("a tela abre zerada, sem dados de exemplo, e não registra pedido", async ({ page }, info) => {
        await abrirSaque(page);
        const posts: string[] = [];
        page.on("request", (r) => r.method() === "POST" && r.url().includes("/api/saques") && posts.push(r.url()));
        await expect(page.locator(".elev-saque-disponivel")).toContainText("R$ 0,00");
        await expect(page.getByRole("button", { name: "Sacar tudo" })).toBeDisabled();
        await expect(page.getByText("O investidor cadastra a chave Pix aqui.")).toBeVisible();
        await expect(page.locator(".elev-saque-resumo")).toContainText("R$ 30,00");
        await expect(page.locator(".elev-saque-resumo")).toContainText("R$ 5,00");
        await page.getByRole("button", { name: "Pedir saque" }).click();
        await expect(page.getByRole("alert")).toContainText("Informe o valor do saque.");
        expect(posts).toEqual([]);
        await expect(page.getByRole("region", { name: "Tabela de pedidos de saque" })).toContainText("Nenhum pedido de saque ainda.");
        await conferirLayout(page, "saque-agora", info.project.name);
    });

    test("fila de saques: abas por status e página acessível", async ({ page }, info) => {
        await abrirPagina(page, "Saques");
        await expect(page.getByRole("region", { name: "Indicadores de saques" })).toContainText("Pedidos pendentes");
        const grupo = page.getByRole("group", { name: "Status dos pedidos" });
        await grupo.getByRole("button", { name: "Pagos" }).click();
        await expect(grupo.getByRole("button", { name: "Pagos" })).toHaveAttribute("aria-pressed", "true");
        await grupo.getByRole("button", { name: /Pendentes/ }).click();
        await expect(page.getByRole("button", { name: "Exportar fila" })).toBeVisible();
        await conferirLayout(page, "admin-saques", info.project.name);
    });
});

test.describe("Saque de verdade: Ivo pede, o admin paga um e recusa outro", () => {
    test.use({ storageState: estadoDe("usuarioSaque") });

    test("pedido, fila do admin, extrato e status de volta para o investidor", async ({ page, browser }, info) => {
        test.skip(info.project.name !== "desktop", "muda os dados da API; roda uma vez só");
        await abrirSaque(page);
        await expect(page.locator(".elev-saque-disponivel")).toContainText("R$ 3.600,00");
        await expect(page.locator(".elev-saque-resumo")).toContainText("Saque mínimo");

        // validações
        const pedir = page.getByRole("button", { name: "Pedir saque" });
        await pedir.click();
        await expect(page.getByText("Informe o valor do saque.")).toBeVisible();
        await expect(page.locator("#saque-valor")).toHaveAttribute("aria-invalid", "true");
        await page.getByLabel("Valor do saque").fill("5000");
        await page.getByLabel("Valor do saque").blur();
        await pedir.click();
        await expect(page.getByText("O valor passa do disponível para saque.")).toBeVisible();
        await page.getByLabel("Valor do saque").fill("20");
        await page.getByLabel("Valor do saque").blur();
        await pedir.click();
        await expect(page.getByText("O saque mínimo é de R$ 30,00.")).toBeVisible();

        // sem chave Pix não pede: cadastra uma (o formato é conferido e a senha é pedida)
        await page.getByLabel("Valor do saque").fill("123");
        await page.getByLabel("Valor do saque").blur();
        // R$ 123 pedidos, taxa de R$ 5: caem R$ 118
        await expect(page.locator(".elev-saque-resumo")).toContainText("R$ 118,00");
        await expect(page.getByText("Nenhuma chave Pix cadastrada. Cadastre uma para pedir o saque.")).toBeVisible();
        await pedir.click();
        await expect(page.getByText("Cadastre uma chave Pix para receber o saque.")).toBeVisible();
        await page.getByRole("button", { name: "Cadastrar chave Pix" }).click();
        const janela = page.getByRole("dialog", { name: "Cadastrar chave Pix" });
        await janela.locator("#pix-chave").fill("111.111.111-11");
        await janela.getByLabel("Sua senha").fill(PERSONAS.usuarioSaque.senha);
        await janela.getByRole("button", { name: "Salvar chave" }).click();
        await expect(janela.getByText("CPF inválido. Confira os números.")).toBeVisible();
        await expect(janela.locator("#pix-chave")).toHaveAttribute("aria-invalid", "true");
        await janela.getByRole("button", { name: "Voltar" }).click();
        await cadastrarChavePix(page, "E-mail", "ivo@elev.demo", PERSONAS.usuarioSaque.senha);
        await expect(page.locator(".elev-saque-destino")).toContainText("Pix — chave e-mail");
        await expect(page.locator(".elev-saque-destino")).toContainText("iv***@elev.demo");

        // pedido 1, na chave e-mail; com ele aberto, não dá para pedir outro
        await pedir.click();
        await expect(page.getByRole("status").filter({ hasText: "Pedido de saque" })).toContainText("R$ 123,00");
        await expect(page.getByRole("status").filter({ hasText: "Pedido de saque" })).toContainText("você recebe R$ 118,00");
        await expect(page.locator(".elev-saque-disponivel")).toContainText("R$ 3.477,00");
        const pedidos = page.getByRole("region", { name: "Tabela de pedidos de saque" });
        await expect(pedidos).toContainText("R$ 123,00");
        await expect(pedidos).toContainText("Em análise");
        await expect(page.getByText("Você já tem um pedido de saque em andamento.")).toBeVisible();
        await expect(pedir).toBeDisabled();

        // o extrato mostra o pedido
        await irPara(page, "Extratos");
        await page.getByRole("button", { name: "Saques" }).click();
        const mov = page.getByRole("region", { name: "Movimentações" });
        await expect(mov).toContainText("Saque via Pix — em análise");
        await expect(mov).toContainText("R$ 123,00");
        await expect(page.getByRole("region", { name: "Indicadores" })).toContainText("1 pedido(s)");

        // admin paga o de R$ 123
        const ctxAdmin = await browser.newContext({ storageState: estadoDe("admin") });
        const adm = await ctxAdmin.newPage();
        await abrirPagina(adm, "Saques");
        const fila = adm.getByRole("region", { name: "Pedidos de saque" });
        await expect(fila).toContainText("Ivo Investidor");
        // o admin vê a chave completa, a taxa e quanto pagar
        const linha = fila.getByRole("row").filter({ hasText: "Ivo Investidor" });
        await expect(linha).toContainText("ivo@elev.demo");
        await expect(linha).toContainText("R$ 118,00");
        await expect(linha).toContainText("taxa R$ 5,00");
        await expect(linha.getByRole("button", { name: "Copiar chave Pix de Ivo Investidor" })).toBeVisible();
        await adm.getByRole("button", { name: "Aprovar e pagar: saque de Ivo Investidor, R$ 123,00" }).click();
        await expect(adm.getByText("Saque de Ivo Investidor (R$ 118,00 no Pix) marcado como pago.")).toBeVisible();

        // pago: o investidor pode pedir de novo; pedido 2, trocando para uma chave celular
        await abrirSaque(page);
        await expect(pedidos).toContainText("Pago");
        await expect(pedir).toBeEnabled();
        await cadastrarChavePix(page, "Celular", "(11) 91234-5678", PERSONAS.usuarioSaque.senha);
        await expect(page.getByRole("button", { name: "Trocar chave Pix (agora: celular)" })).toBeVisible();
        await page.getByLabel("Valor do saque").fill("177");
        await page.getByLabel("Valor do saque").blur();
        await pedir.click();
        await expect(page.locator(".elev-saque-disponivel")).toContainText("R$ 3.300,00");

        // admin recusa o de R$ 177
        await adm.reload();
        await expect(fila.getByRole("row").filter({ hasText: "R$ 177,00" })).toContainText("(11) 91234-5678");
        await adm.getByRole("button", { name: "Recusar saque de Ivo Investidor, R$ 177,00" }).click();
        const dialogo = adm.getByRole("dialog", { name: "Recusar saque de Ivo Investidor" });
        await dialogo.getByRole("button", { name: "Confirmar recusa" }).click();
        await expect(dialogo.locator("#saque-motivo")).toHaveAttribute("aria-invalid", "true");
        await dialogo.getByLabel("Motivo da recusa").fill("Chave Pix em nome de outra pessoa");
        await dialogo.getByRole("button", { name: "Confirmar recusa" }).click();
        await expect(dialogo).toBeHidden();
        const grupo = adm.getByRole("group", { name: "Status dos pedidos" });
        await grupo.getByRole("button", { name: "Pagos" }).click();
        await expect(fila).toContainText("R$ 123,00");
        await grupo.getByRole("button", { name: "Recusados" }).click();
        await expect(fila).toContainText("Chave Pix em nome de outra pessoa");
        await ctxAdmin.close();

        // o investidor vê o resultado; o recusado volta ao disponível
        await abrirSaque(page);
        await expect(pedidos).toContainText("Pago");
        await expect(pedidos).toContainText("Recusado");
        await expect(page.locator(".elev-saque-disponivel")).toContainText("R$ 3.477,00");
    });
});

test.describe("Saque de comissão — Ana (comissão liberada)", () => {
    test.use({ storageState: estadoDe("consultor") });

    test("“Sacar comissões” abre o saque com as comissões creditadas; o pedido entra como Comissão", async ({ page }, info) => {
        await abrirPagina(page, "Meus licenciados");
        await page.getByRole("button", { name: "Sacar comissões" }).click();
        await expect(page.getByRole("heading", { level: 1, name: "Saque agora" })).toBeVisible();
        await expect(page.getByText("Você pode sacar os rendimentos já creditados e as comissões liberadas pela ELEV.")).toBeVisible();
        // Ana captou Iara (R$ 100.000 em 01/12/2026): parcela inicial de 5% = R$ 5.000 já creditada
        const disponivel = await page.locator(".elev-saque-disponivel strong").textContent();
        expect(Number(disponivel!.replace(/[^\d,]/g, "").replace(",", "."))).toBeGreaterThanOrEqual(5_000);
        await expect(page.getByRole("status").filter({ hasText: "Prévia" })).toHaveCount(0);

        test.skip(info.project.name !== "desktop", "o pedido muda os dados da API; roda uma vez só");
        await cadastrarChavePix(page, "Chave aleatória", "123e4567-e89b-12d3-a456-426614174000", PERSONAS.consultor.senha);
        await page.getByLabel("Valor do saque").fill("321");
        await page.getByLabel("Valor do saque").blur();
        await page.getByRole("button", { name: "Pedir saque" }).click();
        await expect(page.getByRole("status").filter({ hasText: "Pedido de saque" })).toContainText("R$ 321,00");
        await expect(page.getByRole("region", { name: "Tabela de pedidos de saque" })).toContainText("Em análise");
    });
});
