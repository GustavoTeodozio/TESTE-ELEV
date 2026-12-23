import AxeBuilder from "@axe-core/playwright";
import { expect, request, test, type Page } from "@playwright/test";
import { alvosPequenos, cadastrarChavePix, elementosForaDaTela, menu, textosCortados } from "./helpers";
import { estadoDe, PERSONAS } from "./personas";

/**
 * Configurações (tela 13): perfil, segurança, recebimento, notificações, privacidade.
 * O que muda dados roda só no desktop. A troca de senha de verdade fica nos testes da API:
 * aqui ela derrubaria as sessões salvas das personas, que os outros testes usam.
 */

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const abrir = async (page: Page) => {
    await page.goto("/configuracoes");
    await expect(page.getByRole("heading", { level: 1, name: "Configurações" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Perfil" })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
};
const secao = (page: Page, nome: string) => page.getByRole("region", { name: nome, exact: true });

test.describe("Configurações — investidor (Igor)", () => {
    test.use({ storageState: estadoDe("usuario") });

    test("abre pelo menu e pelo sino; layout e acessibilidade", async ({ page }, info) => {
        await page.goto("/");
        await menu(page).waitFor();
        if (info.project.name === "celular") {
            await menu(page).getByRole("button", { name: "Mais", exact: true }).click();
            await page.getByRole("dialog", { name: "Mais opções" }).getByRole("button", { name: "Configurações" }).click();
        } else {
            await page.getByRole("button", { name: "Configurações" }).click();
        }
        await expect(page.getByRole("heading", { level: 1, name: "Configurações" })).toBeVisible();
        await expect(page.locator(".elev-header-eyebrow")).toHaveText("Sua conta");
        await expect(page).toHaveURL(/\/configuracoes$/);

        await page.goto("/");
        // o sino abre a lista de avisos; "Preferências" leva a Configurações › Notificações
        await page.locator(".elev-sino:visible").getByRole("button", { name: /^Notificações/ }).click();
        await expect(page.locator(".elev-sino-painel")).toContainText("Notificações");
        await page.getByRole("button", { name: "Preferências" }).click();
        await expect(page).toHaveURL(/\/configuracoes#notificacoes$/);
        await expect(secao(page, "Notificações")).toBeInViewport();

        await abrir(page);
        const perfil = secao(page, "Perfil");
        await expect(perfil.getByLabel("Nome completo")).toHaveValue("Igor Investidor");
        await expect(perfil.getByLabel("Nome completo")).toHaveAttribute("readonly", "");
        await expect(perfil.getByLabel("CPF")).toHaveValue(/^\d{3}\.\*\*\*\.\*\*\*-\d{2}$/);
        await expect(perfil.getByLabel("E-mail")).toHaveValue("igor@elev.demo");
        await expect(secao(page, "Segurança")).toContainText("este aparelho");
        await expect(secao(page, "Segurança")).toContainText("Em breve");

        await page.screenshot({ path: `test-results/telas/${info.project.name}/configuracoes.png`, fullPage: true });
        expect(await elementosForaDaTela(page), "elementos que passam da borda direita").toEqual([]);
        expect(await textosCortados(page), "textos escondidos por falta de espaço").toEqual([]);
        if (info.project.name !== "desktop") expect(await alvosPequenos(page), "botões/campos pequenos demais para o dedo").toEqual([]);
        const r = await new AxeBuilder({ page }).withTags(WCAG).analyze();
        expect(r.violations.map((v) => `[${v.impact}] ${v.id}: ${v.help} — ${v.nodes.length}× (ex.: ${v.nodes[0]?.target.join(" ")})`)).toEqual([]);
    });

    test("senha: confere os campos e recusa a senha atual errada", async ({ page }) => {
        await abrir(page);
        const s = secao(page, "Segurança");
        await s.getByRole("button", { name: "Alterar senha" }).click();
        await expect(s.getByText("Informe a senha atual.")).toBeVisible();
        await expect(page.locator("#cfg-senhaAtual")).toBeFocused();
        await page.locator("#cfg-senhaAtual").fill("errada-123");
        await page.locator("#cfg-novaSenha").fill("novaSenha2026");
        await page.locator("#cfg-confirmar").fill("outraSenha2026");
        await s.getByRole("button", { name: "Alterar senha" }).click();
        await expect(s.getByText("As senhas não são iguais.")).toBeVisible();
        await page.locator("#cfg-confirmar").fill("novaSenha2026");
        await s.getByRole("button", { name: "Alterar senha" }).click();
        await expect(s.getByText("Senha atual incorreta.")).toBeVisible();
        await expect(page.locator("#cfg-senhaAtual")).toHaveAttribute("aria-invalid", "true");
    });

    test("encerramento é recusado com contrato ativo; baixa a cópia dos dados", async ({ page }) => {
        await abrir(page);
        const p = secao(page, "Privacidade e conta");
        await p.getByRole("button", { name: "Pedir encerramento" }).click();
        const dialogo = page.getByRole("dialog", { name: "Pedir encerramento da conta" });
        await dialogo.getByRole("button", { name: "Confirmar pedido" }).click();
        await expect(dialogo).toContainText("contratos ativos");
        await dialogo.getByRole("button", { name: "Voltar" }).click();
        await expect(dialogo).toBeHidden();

        const download = page.waitForEvent("download");
        await p.getByRole("button", { name: "Baixar meus dados" }).click();
        const arquivo = await download;
        expect(arquivo.suggestedFilename()).toMatch(/^meus-dados-elev-\d{4}-\d{2}-\d{2}\.json$/);
        const json = JSON.parse(await (await import("node:fs/promises")).readFile((await arquivo.path())!, "utf-8"));
        expect(json.cadastro.email).toBe("igor@elev.demo");
        expect(json.aportes.length).toBeGreaterThan(0);
        await expect(p.getByRole("status")).toHaveText("Cópia dos seus dados baixada.");
    });

    test("salva perfil, notificações e chave Pix; desconecta outro aparelho", async ({ page }, info) => {
        test.skip(info.project.name !== "desktop", "muda os dados da API; roda uma vez só");
        await abrir(page);

        // perfil: celular com máscara, salvo e mantido após recarregar
        const perfil = secao(page, "Perfil");
        await perfil.getByLabel("Celular (WhatsApp)").fill("11987654321");
        await expect(perfil.getByLabel("Celular (WhatsApp)")).toHaveValue("(11) 98765-4321");
        await perfil.getByLabel("CEP").fill("1");
        await perfil.getByRole("button", { name: "Salvar alterações" }).click();
        await expect(perfil.getByText("CEP inválido.")).toBeVisible();
        await expect(page.locator("#cfg-cep")).toBeFocused();
        await perfil.getByLabel("CEP").fill("07000000");
        await perfil.getByRole("button", { name: "Salvar alterações" }).click();
        await expect(perfil.getByRole("status")).toHaveText("Alterações salvas.");

        // notificações: salvam a cada mudança
        const n = secao(page, "Notificações");
        const novidades = n.getByRole("switch", { name: "Novidades da ELEV" });
        await expect(novidades).toHaveAttribute("aria-checked", "false");
        await novidades.click();
        await expect(n.getByRole("status")).toHaveText("Preferências salvas.");

        // Pix: sem chave até cadastrar; senha errada e CNPJ inválido são barrados; depois troca para celular
        const r = secao(page, "Recebimento");
        await expect(r).toContainText("Nenhuma chave Pix cadastrada");
        await r.getByRole("button", { name: "Cadastrar chave Pix" }).click();
        const dialogo = page.getByRole("dialog", { name: "Cadastrar chave Pix" });
        await dialogo.locator(".p-dropdown", { has: page.locator("#pix-tipo") }).click();
        await page.getByRole("option", { name: "CNPJ", exact: true }).click();
        await dialogo.locator("#pix-chave").fill("11.222.333/0001-81");
        await dialogo.getByLabel("Sua senha").fill("errada-123");
        await dialogo.getByRole("button", { name: "Salvar chave" }).click();
        await expect(dialogo).toContainText("Senha atual incorreta.");
        await dialogo.locator("#pix-chave").fill("11.222.333/0001-00");
        await dialogo.getByLabel("Sua senha").fill(PERSONAS.usuario.senha);
        await dialogo.getByRole("button", { name: "Salvar chave" }).click();
        await expect(dialogo).toContainText("CNPJ inválido. Confira os números.");
        await dialogo.locator("#pix-chave").fill("11.222.333/0001-81");
        await dialogo.getByRole("button", { name: "Salvar chave" }).click();
        await expect(dialogo).toBeHidden();
        await expect(r).toContainText("Pix · chave CNPJ");
        await expect(r.getByRole("status")).toContainText("os próximos saques vão para a chave CNPJ");
        await cadastrarChavePix(page, "Celular", "(11) 98765-4321", PERSONAS.usuario.senha);
        await expect(r).toContainText("Pix · chave celular");
        await expect(r).toContainText("(11) *****-4321");

        await page.reload();
        await expect(secao(page, "Perfil").getByLabel("Celular (WhatsApp)")).toHaveValue("(11) 98765-4321");
        await expect(secao(page, "Notificações").getByRole("switch", { name: "Novidades da ELEV" })).toHaveAttribute("aria-checked", "true");
        await expect(secao(page, "Recebimento")).toContainText("Pix · chave celular");

        // um login de outro aparelho aparece na lista e sai com "Desconectar"
        const outro = await request.newContext({ baseURL: "http://localhost:5180", userAgent: "Mozilla/5.0 (X11; Linux x86_64; rv:130.0) Gecko/20100101 Firefox/130.0" });
        expect((await outro.post("/api/auth/login", { data: PERSONAS.usuario })).ok()).toBe(true);
        await page.reload();
        const s = secao(page, "Segurança");
        await s.getByRole("button", { name: /^Desconectar Firefox · Linux/ }).click();
        await expect(s.getByRole("button", { name: /^Desconectar Firefox · Linux/ })).toHaveCount(0);
        expect((await outro.get("/api/conta")).status()).toBe(401);
        await outro.dispose();
    });
});

test.describe("Configurações — administrador", () => {
    test.use({ storageState: estadoDe("admin") });

    test("sem pedidos de encerramento nem revogação; endereço opcional", async ({ page }) => {
        await abrir(page);
        await expect(page.locator(".elev-header-eyebrow")).toHaveText("Sua conta");
        const p = secao(page, "Privacidade e conta");
        await expect(p.getByRole("button", { name: "Baixar meus dados" })).toBeVisible();
        await expect(p.getByRole("button", { name: "Pedir encerramento" })).toHaveCount(0);
        await expect(p.getByRole("button", { name: "Revogar consentimento" })).toHaveCount(0);
        // ninguém começa com chave Pix: cada um cadastra a sua
        await expect(secao(page, "Recebimento")).toContainText("Nenhuma chave Pix cadastrada");
        await expect(secao(page, "Recebimento").getByRole("button", { name: "Cadastrar chave Pix" })).toBeVisible();
    });
});
