import AxeBuilder from "@axe-core/playwright";
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { abrirPagina } from "./helpers";
import { estadoDe } from "./personas";

/**
 * Documento com foto que se perdeu no servidor: o admin confere em Cadastros › Contas e pede de novo;
 * a pessoa vê a faixa no topo e anexa. Na rede de teste todos os arquivos existem: para simular a conta
 * sem arquivo, a resposta da conferência é trocada (o pedido e o envio são de verdade). Pessoa: Bruno.
 */

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

test.describe("admin", () => {
    test.use({ storageState: estadoDe("admin") });

    test("conferir documentos: com todos os arquivos, avisa que estão todos ok", async ({ page }, info) => {
        await abrirPagina(page, "Cadastros");
        await page.getByRole("tab", { name: "Contas" }).click();
        const painel = page.getByRole("region", { name: "Documentos com foto" });
        await painel.getByRole("button", { name: "Só conferir" }).click();
        await expect(painel).toContainText("todos os documentos abrem");
        const r = await new AxeBuilder({ page }).include(".elev-conferir-doc").withTags(WCAG).analyze();
        expect(r.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
        await painel.screenshot({ path: `test-results/telas/${info.project.name}/conferir-documentos-ok.png` });
    });

    test("conferir e pedir automaticamente: pede confirmação; com todos os arquivos, nenhum pedido sai", async ({ page }, info) => {
        await abrirPagina(page, "Cadastros");
        await page.getByRole("tab", { name: "Contas" }).click();
        const painel = page.getByRole("region", { name: "Documentos com foto" });
        await painel.getByRole("button", { name: "Conferir e pedir automaticamente" }).click();
        const janela = page.getByRole("dialog", { name: "Conferir e pedir automaticamente" });
        await expect(janela).toContainText("Quem já recebeu o pedido não recebe de novo.");
        await page.screenshot({ path: `test-results/telas/${info.project.name}/conferir-automatico.png` });
        await janela.getByRole("button", { name: "Conferir e pedir" }).click();
        await expect(janela).toBeHidden();
        await expect(painel.getByRole("status").filter({ hasText: "Nenhum pedido enviado" })).toBeVisible();
    });

    test("conta sem arquivo: o admin pede, Bruno vê a faixa, anexa e a faixa some", async ({ page, browser }, info) => {
        test.skip(info.project.name !== "desktop", "muda os dados da API; roda uma vez só");
        await abrirPagina(page, "Cadastros");
        await page.getByRole("tab", { name: "Contas" }).click();
        const linhaBruno = page.getByRole("row").filter({ hasText: "bruno@elev.demo" }).first();
        await expect(linhaBruno).toBeVisible();
        // id do Bruno, pelo botão de editar a conta dele
        const contas = await page.evaluate(async () => (await (await fetch("/api/admin/contas")).json()).itens as { id: string; email: string; nome: string }[]);
        const bruno = contas.find((c) => c.email === "bruno@elev.demo")!;
        await page.route("**/api/admin/documentos/conferir", (r) =>
            r.fulfill({ json: { conferidas: contas.length, emailLigado: false, faltando: [{ id: bruno.id, nome: bruno.nome, email: bruno.email, motivo: "ausente", pedidoEm: null }] } }),
        );
        const painel = page.getByRole("region", { name: "Documentos com foto" });
        await painel.getByRole("button", { name: "Só conferir" }).click();
        await expect(painel).toContainText("1 de");
        await expect(painel).toContainText("Arquivo não está mais no servidor");
        await painel.screenshot({ path: `test-results/telas/${info.project.name}/conferir-documentos-faltando.png` });
        await painel.getByRole("button", { name: `Pedir o documento de ${bruno.nome}` }).click();
        await expect(painel.getByRole("status").filter({ hasText: "Pedido enviado" })).toBeVisible();
        await expect(painel.getByRole("list", { name: "Contas sem o documento" })).toContainText("Pedido");
        await expect(painel.getByRole("button", { name: /Pedir a todos \(0\)/ })).toBeDisabled();

        // Bruno entra: vê a faixa e anexa o documento
        const ctxBruno = await browser.newContext({ storageState: estadoDe("consultorB") });
        const pb = await ctxBruno.newPage();
        await pb.goto("/");
        const faixa = pb.getByRole("region", { name: "Envie de novo seu documento com foto" });
        await expect(faixa).toBeVisible();
        await pb.screenshot({ path: `test-results/telas/${info.project.name}/aviso-documento.png` });
        await faixa.locator('input[type="file"]').setInputFiles({ name: "rg.png", mimeType: "image/png", buffer: readFileSync("public/brand/elev-v.png") });
        await expect(pb.getByRole("status").filter({ hasText: "Documento enviado" })).toBeVisible();
        await pb.reload();
        await expect(pb.getByRole("navigation", { name: "Navegação principal" })).toBeVisible();
        await expect(pb.getByRole("region", { name: "Envie de novo seu documento com foto" })).toHaveCount(0);
        await ctxBruno.close();
    });
});
