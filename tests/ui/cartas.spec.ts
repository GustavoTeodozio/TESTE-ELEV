import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { abrirPagina, alvosPequenos, elementosForaDaTela, textosCortados } from "./helpers";
import { estadoDe } from "./personas";

/**
 * Carta fiança: o investidor pede a de cada aporte confirmado; o admin anexa o PDF da seguradora
 * (libera o download) ou recusa com motivo. Igor tem aportes confirmados; Ana (persona padrão), nenhum.
 */

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const AVISO = "A carta-fiança será disponibilizada em até 7 dias para download nesta área assim que emitida pela seguradora.";
const PDF = Buffer.from("%PDF-1.4\n% carta fianca de teste\n%%EOF", "latin1");

const conferirLayout = async (page: Page, nome: string, projeto: string) => {
    await page.screenshot({ path: `test-results/telas/${projeto}/${nome}.png`, fullPage: true });
    expect(await elementosForaDaTela(page), "elementos que passam da borda direita").toEqual([]);
    expect(await textosCortados(page), "textos escondidos por falta de espaço").toEqual([]);
    if (projeto !== "desktop") expect(await alvosPequenos(page), "botões/campos pequenos demais para o dedo").toEqual([]);
    const r = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(r.violations.map((v) => `[${v.impact}] ${v.id}: ${v.help} — ${v.nodes.length}× (ex.: ${v.nodes[0]?.target.join(" ")})`)).toEqual([]);
};

test("sem aporte confirmado: a tela explica o prazo e como pedir", async ({ page }, info) => {
    await abrirPagina(page, "Carta fiança");
    const cartao = page.getByRole("region", { name: "Cartas fiança dos seus aportes" });
    await expect(cartao).toContainText(AVISO);
    await expect(cartao).toContainText("Faça um aporte para solicitar a carta fiança.");
    // o botão do topo aparece sempre, apagado e explicado quando não há aporte confirmado
    const botao = cartao.getByRole("button", { name: "Solicitar carta fiança", exact: true });
    await expect(botao).toBeVisible();
    await expect(botao).toBeDisabled();
    await expect(botao).toHaveAccessibleDescription(/Faça um aporte para solicitar/);
    await conferirLayout(page, "carta-fianca-vazia", info.project.name);
});

test.describe("admin", () => {
    test.use({ storageState: estadoDe("admin") });

    test("Carta fiança fica no menu do admin, com as solicitações por status", async ({ page }, info) => {
        await abrirPagina(page, "Carta fiança");
        await expect(page.getByRole("heading", { level: 2, name: "Solicitações de carta fiança" })).toBeVisible();
        const grupo = page.getByRole("group", { name: "Status das solicitações" });
        await grupo.getByRole("button", { name: "Todas" }).click();
        await expect(grupo.getByRole("button", { name: "Todas" })).toHaveAttribute("aria-pressed", "true");
        await grupo.getByRole("button", { name: /Pendentes/ }).click();
        await conferirLayout(page, "admin-cartas", info.project.name);
    });
});

test.describe("Igor pede, o admin libera e ele baixa", () => {
    test.use({ storageState: estadoDe("usuario") });

    test("pedido, fila do admin, PDF anexado e download", async ({ page, browser }, info) => {
        test.skip(info.project.name !== "desktop", "muda os dados da API; roda uma vez só");
        await abrirPagina(page, "Carta fiança");
        const cartao = page.getByRole("region", { name: "Cartas fiança dos seus aportes" });
        await expect(cartao).toContainText(AVISO);
        // botão do topo: abre a janela com os aportes que ainda podem pedir, o primeiro já marcado
        const linhaAporte = cartao.getByRole("button", { name: /^Solicitar a carta fiança do aporte/ }).first();
        const rotulo = (await linhaAporte.getAttribute("aria-label"))!.replace("Solicitar a carta fiança do ", "");
        await cartao.getByRole("button", { name: "Solicitar carta fiança", exact: true }).click();
        const janela = page.getByRole("dialog", { name: "Solicitar carta fiança" });
        const opcoes = janela.getByRole("radio");
        await expect(opcoes.first()).toBeChecked();
        await page.screenshot({ path: `test-results/telas/${info.project.name}/carta-fianca-escolher.png` });
        // rotulo = "aporte de 01/12/2026, R$ 100.000,00": marca a opção desse mesmo aporte (pela data)
        const data = rotulo.replace("aporte de ", "").split(",")[0]!;
        await janela.getByRole("radio", { name: new RegExp(data.replace(/\//g, "\\/")) }).first().check();
        await janela.getByRole("button", { name: "Solicitar", exact: true }).click();
        await expect(janela).toBeHidden();
        await expect(page.getByRole("status")).toContainText("Carta fiança solicitada.");
        const linha = cartao.getByRole("listitem").filter({ has: page.getByText("aguardando a seguradora") }).first();
        await expect(linha).toContainText("Solicitada");

        // admin: a solicitação aparece; ele anexa o PDF
        const ctxAdmin = await browser.newContext({ storageState: estadoDe("admin") });
        const adm = await ctxAdmin.newPage();
        await abrirPagina(adm, "Carta fiança");
        const fila = adm.getByRole("region", { name: "Solicitações de carta fiança" });
        const pedido = fila.getByRole("row").filter({ hasText: "Igor" }).first();
        await expect(pedido).toContainText("Solicitada");
        await pedido.locator('input[type="file"]').setInputFiles({ name: "carta.pdf", mimeType: "application/pdf", buffer: PDF });
        await expect(adm.getByRole("status")).toContainText("liberada para download");
        await adm.getByRole("group", { name: "Status das solicitações" }).getByRole("button", { name: "Liberadas" }).click();
        await expect(fila.getByRole("row").filter({ hasText: "Igor" }).first()).toContainText("Disponível");
        await ctxAdmin.close();

        // Igor vê "Disponível" e baixa o PDF
        await page.reload();
        const baixar = page.getByRole("button", { name: `Baixar carta fiança do ${rotulo}` });
        await expect(baixar).toBeVisible();
        await page.screenshot({ path: `test-results/telas/${info.project.name}/carta-fianca-disponivel.png`, fullPage: true });
        const download = page.waitForEvent("download");
        await baixar.click();
        expect((await download).suggestedFilename()).toMatch(/^carta-fianca-elev-.+\.pdf$/);
    });
});
