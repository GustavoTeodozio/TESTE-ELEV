import { expect, test, type Browser, type Page } from "@playwright/test";
import { emailPara, senhaDoEmail } from "./emails";
import { abrirPagina, cadastrarChavePix, irPara } from "./helpers";
import { estadoDe, SEM_SESSAO } from "./personas";

/**
 * Jornada completa, de ponta a ponta, só pela tela (como as pessoas usam):
 *
 *  1. Júlia se cadastra pelo link de indicação de Ana.
 *  2. O admin aprova e o sistema manda o login e a senha provisória de 8 caracteres por e-mail.
 *  3. Júlia entra com a senha do e-mail, cria a própria senha e faz um aporte de R$ 10.000.
 *  4. O admin confirma o pagamento; o contrato de Júlia fica Ativo.
 *  5. Ana vê Júlia na rede dela.
 *  6. Júlia indica Kaio pelo próprio link; o admin aprova; Kaio recebe o e-mail, cria a senha e aporta R$ 10.000; o admin confirma.
 *  7. A comissão de Júlia (5% de R$ 10.000 = R$ 500) fica guardada: aviso na Meus licenciados e nada para sacar.
 *  8. O admin marca "Comissão liberada" na conta de Júlia; os R$ 500 entram no saque.
 *  9. Júlia pede o saque da comissão e o admin paga; Júlia vê "Pago".
 *
 * Muda os dados da API: roda só no desktop, numa sequência única.
 */

const SENHA = "Jornada2026";
const JULIA = { nome: "Júlia Jornada", email: "julia.jornada@elev.demo", cpf: cpfValido("512340987") };
const KAIO = { nome: "Kaio Kaminski", email: "kaio.kaminski@elev.demo", cpf: cpfValido("623451098") };

test.describe("Jornada completa: cadastro, aporte, indicação, comissão e saque", () => {
    test.use({ storageState: SEM_SESSAO });

    test("do link de indicação ao saque da comissão", async ({ page, browser }, info) => {
        test.skip(info.project.name !== "desktop", "muda os dados da API; roda uma vez só");
        test.setTimeout(300_000);

        const admin = await abrirComo(browser, "admin");
        const ana = await abrirComo(browser, "consultor");

        // ---------- 1. Júlia se cadastra pelo link de Ana ----------
        const linkAna = await linkDeIndicacao(ana);
        await test.step("Júlia se cadastra pelo link de Ana", async () => {
            await cadastrarPeloLink(page, linkAna, JULIA, "Ana Albuquerque");
        });

        // ---------- 2. Admin aprova ----------
        await test.step("admin aprova Júlia e o acesso vai por e-mail", () => aprovar(admin, JULIA, "Ana Albuquerque"));

        // ---------- 3. Júlia cria a senha, entra e aporta ----------
        await test.step("Júlia entra com a senha do e-mail e cria a própria", async () => {
            await entrarPeloEmail(page, JULIA);
        });
        await test.step("Júlia faz um aporte de R$ 10.000", async () => {
            await aportar(page, "10000", "R$ 10.000,00");
        });

        // ---------- 4. Admin confirma o pagamento ----------
        await test.step("admin confirma o pagamento do aporte de Júlia", async () => {
            await confirmarPagamento(admin, JULIA.nome, "R$ 10.000,00");
            await abrirPagina(page, "Meus investimentos");
            const contrato = page.getByRole("region", { name: "Meus contratos" }).getByRole("row").filter({ hasText: /R\$\s10\.000,00/ });
            await expect(contrato).toContainText("Ativo");
            await expect(contrato).not.toContainText("Aguardando pagamento");
        });

        // ---------- 5. Ana vê Júlia na rede ----------
        await test.step("Ana vê Júlia no nível 1 da rede", async () => {
            await abrirPagina(ana, "Meus licenciados");
            const julia = ana.getByRole("tree", { name: "Sua rede" }).getByRole("treeitem").filter({ hasText: JULIA.nome }).first();
            await expect(julia).toContainText("1ª geração");
        });

        // ---------- 6. Júlia indica Kaio ----------
        const linkJulia = await test.step("Júlia vê o próprio link e a comissão guardada", async () => {
            await abrirPagina(page, "Meus licenciados");
            await expect(page.getByText("Suas comissões ficam guardadas")).toBeVisible();
            return page.getByRole("textbox", { name: "Link de indicação" }).inputValue();
        });
        expect(linkJulia).toMatch(/\/convite\/[\w-]+$/);

        const kaio = await browser.newContext({ storageState: SEM_SESSAO });
        const paginaKaio = await kaio.newPage();
        await test.step("Kaio se cadastra pelo link de Júlia", async () => {
            await cadastrarPeloLink(paginaKaio, linkJulia, KAIO, JULIA.nome);
        });
        await test.step("Kaio aparece em análise na rede de Júlia", async () => {
            await page.reload();
            await irPara(page, "Meus licenciados");
            const no = page.getByRole("tree", { name: "Sua rede" }).getByRole("treeitem").filter({ hasText: KAIO.nome }).first();
            await expect(no).toContainText("1ª geração");
            await expect(no).toContainText("Em análise");
        });
        await test.step("admin aprova Kaio, ligado a Júlia", () => aprovar(admin, KAIO, JULIA.nome));
        await test.step("Kaio entra pelo e-mail, cria a senha e aporta R$ 10.000; admin confirma", async () => {
            await entrarPeloEmail(paginaKaio, KAIO);
            await aportar(paginaKaio, "10000", "R$ 10.000,00");
            await confirmarPagamento(admin, KAIO.nome, "R$ 10.000,00");
        });
        await test.step("Ana vê Kaio no nível 2, abaixo de Júlia", async () => {
            await ana.reload();
            await irPara(ana, "Meus licenciados");
            const no = ana.getByRole("tree", { name: "Sua rede" }).getByRole("treeitem").filter({ hasText: KAIO.nome }).first();
            await expect(no).toContainText("2ª geração");
        });

        // ---------- 7. Comissão guardada: nada para sacar ----------
        await test.step("sem liberação, a comissão de Júlia não entra no saque", async () => {
            await abrirSaque(page);
            await expect(page.locator(".elev-saque-disponivel")).toContainText("R$ 0,00");
        });

        // ---------- 8. Admin libera a comissão ----------
        await test.step("admin marca “Comissão liberada” na conta de Júlia", async () => {
            await admin.goto("/admin/cadastros");
            await admin.getByRole("tab", { name: "Contas" }).click();
            const linha = admin.getByRole("row").filter({ hasText: JULIA.email });
            await expect(linha).toContainText("Guardada");
            await linha.getByRole("button", { name: `Editar ${JULIA.nome}` }).click();
            const dialogo = admin.getByRole("dialog", { name: `Editar ${JULIA.nome}` });
            const caixa = dialogo.getByRole("checkbox", { name: /^Comissão liberada/ });
            await expect(caixa).not.toBeChecked();
            await dialogo.locator('label[for="editar-comissao"]').click();
            await expect(caixa).toBeChecked();
            await dialogo.getByRole("button", { name: "Salvar" }).click();
            await expect(dialogo).toBeHidden();
            await expect(linha).toContainText("Liberada");
        });

        // ---------- 9. Júlia saca a comissão; admin paga ----------
        await test.step("os R$ 500 de comissão (5% de R$ 10.000) entram no saque e o aviso some", async () => {
            await abrirPagina(page, "Meus licenciados");
            await expect(page.getByText("Suas comissões ficam guardadas")).toHaveCount(0);
            await abrirSaque(page);
            await expect(page.locator(".elev-saque-disponivel")).toContainText("R$ 500,00");
        });
        await test.step("Júlia pede o saque de R$ 500 e o pedido entra como Comissão", async () => {
            await cadastrarChavePix(page, "CPF", JULIA.cpf, SENHA);
            await page.getByLabel("Valor do saque").fill("500");
            await page.getByLabel("Valor do saque").blur();
            await page.getByRole("button", { name: "Pedir saque" }).click();
            await expect(page.getByRole("status").filter({ hasText: "Pedido de saque" })).toContainText("R$ 500,00");
            await expect(page.locator(".elev-saque-disponivel")).toContainText("R$ 0,00");
            const pedidos = page.getByRole("region", { name: "Tabela de pedidos de saque" });
            await expect(pedidos).toContainText("R$ 500,00");
            await expect(pedidos).toContainText("Em análise");
        });
        await test.step("admin vê o pedido como Comissões, paga e Júlia vê “Pago”", async () => {
            await abrirPagina(admin, "Saques");
            const pedido = admin.getByRole("region", { name: "Pedidos de saque" }).getByRole("row").filter({ hasText: JULIA.nome });
            await expect(pedido).toContainText("Comissões");
            await admin.getByRole("button", { name: `Aprovar e pagar: saque de ${JULIA.nome}, R$ 500,00` }).click();
            await expect(admin.getByText(`Saque de ${JULIA.nome} (R$ 495,00 no Pix) marcado como pago.`)).toBeVisible();
            await abrirSaque(page);
            await expect(page.getByRole("region", { name: "Tabela de pedidos de saque" })).toContainText("Pago");
        });

        await kaio.close();
        await admin.context().close();
        await ana.context().close();
    });
});

// ---------------------------------------------------------------------------

type Pessoa = { nome: string; email: string; cpf: string };

async function abrirComo(browser: Browser, persona: "admin" | "consultor") {
    const ctx = await browser.newContext({ storageState: estadoDe(persona) });
    return ctx.newPage();
}

async function linkDeIndicacao(page: Page) {
    await abrirPagina(page, "Meus licenciados");
    return page.getByRole("textbox", { name: "Link de indicação" }).inputValue();
}

/** Preenche o formulário público de cadastro e envia. */
async function cadastrarPeloLink(page: Page, link: string, p: Pessoa, indicador: string) {
    await page.goto(new URL(link).pathname);
    await expect(page.getByRole("heading", { level: 1, name: "Crie sua conta ELEV" })).toBeVisible();
    await expect(page.getByText(`Você foi indicado(a) por ${indicador}`)).toBeVisible();
    await page.getByLabel("Nome completo", { exact: true }).fill(p.nome);
    await page.getByLabel("CPF", { exact: true }).fill(p.cpf);
    await page.getByLabel("Data de nascimento", { exact: true }).fill("1990-05-20");
    await page.getByLabel("E-mail", { exact: true }).fill(p.email);
    await page.getByLabel("CEP", { exact: true }).fill("01310100");
    await page.getByLabel("Endereço (rua, avenida…)").fill("Avenida Paulista");
    await page.getByLabel("Número", { exact: true }).fill("1000");
    await page.getByLabel("Bairro", { exact: true }).fill("Bela Vista");
    await page.getByLabel("Cidade", { exact: true }).fill("São Paulo");
    await page.locator(".p-dropdown", { has: page.locator("#convite-uf") }).click();
    await page.getByRole("option", { name: "SP", exact: true }).click();
    await page.locator("#convite-documento").setInputFiles({
        name: "rg.png",
        mimeType: "image/png",
        buffer: Buffer.from("89504E470D0A1A0A0000000D4948445200000001000000010806000000", "hex"),
    });
    await page.getByText("e autorizo o tratamento dos meus dados").click();
    await page.getByRole("button", { name: "Enviar cadastro" }).click();
    await expect(page.getByRole("heading", { name: "Cadastro enviado" })).toBeVisible();
}

/** Admin aprova o cadastro na tela de Cadastros: o acesso vai por e-mail (sem link para repassar). */
async function aprovar(admin: Page, p: Pessoa, indicador: string) {
    await admin.goto("/admin/cadastros");
    await expect(admin.getByRole("heading", { level: 1, name: "Cadastros" })).toBeVisible();
    await admin.getByRole("button", { name: `Analisar cadastro de ${p.nome}` }).click();
    const dialogo = admin.getByRole("dialog", { name: `Cadastro de ${p.nome}` });
    await expect(dialogo).toContainText(indicador);
    await dialogo.getByRole("button", { name: "Aprovar", exact: true }).click();
    await expect(dialogo).toContainText(`Conta ativada, vinculada a ${indicador}.`);
    await expect(dialogo).toContainText(`Login e senha provisória enviados para ${p.email}`);
    await expect(dialogo.getByLabel(/Link para a pessoa criar a senha/)).toHaveCount(0);
    await admin.keyboard.press("Escape");
}

/** Lê o e-mail de acesso, entra com a senha provisória e cria a própria senha na troca obrigatória. */
async function entrarPeloEmail(page: Page, p: Pessoa) {
    const m = await emailPara(p.email);
    expect(m.assunto).toBe("Seu acesso à ELEV Invest");
    const provisoria = senhaDoEmail(m);
    expect(provisoria).toMatch(/^[a-zA-Z2-9]{8}$/);
    await page.goto("/login");
    await page.getByLabel("E-mail").fill(p.email);
    await page.locator("#login-senha").fill(provisoria);
    await page.getByRole("button", { name: "Entrar" }).click();
    // antes do painel, a troca obrigatória
    await expect(page.getByRole("heading", { level: 1, name: "Crie a sua senha" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Navegação principal" })).toHaveCount(0);
    await page.locator("#senha-provisoria").fill(provisoria);
    await page.locator("#nova-senha").fill(SENHA);
    await page.locator("#confirmar-senha").fill(SENHA);
    await page.getByRole("button", { name: "Salvar e entrar" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Visão geral");
}

async function aportar(page: Page, valor: string, valorBr: string) {
    await abrirPagina(page, "Meus investimentos");
    const cartao = page.getByRole("region", { name: "Novo aporte" });
    await page.getByLabel("Valor do aporte").fill(valor);
    await page.getByLabel("Valor do aporte").blur();
    await page.getByRole("button", { name: "Confirmar aporte" }).click();
    await expect(cartao.getByRole("status")).toContainText(valorBr);
    const contrato = page.getByRole("region", { name: "Meus contratos" }).getByRole("row").filter({ hasText: valorBr });
    await expect(contrato).toContainText("Aguardando pagamento");
}

async function confirmarPagamento(admin: Page, nome: string, valorBr: string) {
    await abrirPagina(admin, "Comissões");
    const tabela = admin.getByRole("region", { name: "Tabela de aportes registrados" });
    const linha = tabela.getByRole("row").filter({ hasText: nome }).filter({ hasText: valorBr });
    await expect(linha).toContainText("Aguardando");
    await tabela.getByRole("button", { name: `Confirmar pagamento do aporte de ${nome} • ${valorBr}` }).click();
    await expect(linha).toContainText("Confirmado");
}

async function abrirSaque(page: Page) {
    await abrirPagina(page, "Meus investimentos");
    await page.getByRole("button", { name: "Saque agora" }).first().click();
    await expect(page.getByRole("heading", { level: 1, name: "Saque agora" })).toBeVisible();
}

/** CPF com dígitos verificadores válidos a partir de 9 dígitos. */
function cpfValido(base: string) {
    const d = base.split("").map(Number);
    const calc = (len: number) => {
        const s = d.slice(0, len).reduce((acc, x, i) => acc + x * (len + 1 - i), 0);
        const r = (s * 10) % 11;
        return r === 10 ? 0 : r;
    };
    d.push(calc(9));
    d.push(calc(10));
    return d.join("");
}
