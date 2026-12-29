import { expect, type Page } from "@playwright/test";

/** Páginas do investidor (persona padrão dos testes: Ana): todas as do menu padrão, inclusive Meus licenciados. */
export const PAGINAS = [
    { id: "overview", menu: "Visão geral" },
    { id: "investimentos", menu: "Meus investimentos" },
    { id: "rentabilidade", menu: "Rentabilidade" },
    { id: "equipe", menu: "Meus licenciados" },
    { id: "simulador", menu: "Simulador" },
    { id: "extratos", menu: "Extratos" },
    { id: "assistente", menu: "Assistente IA" },
] as const;

export const menu = (page: Page) => page.getByRole("navigation", { name: "Navegação principal" });

/** Vai para uma página pelo menu. No celular, páginas fora das 4 abas ficam na folha "Mais". */
export const irPara = async (page: Page, nome: string) => {
    await menu(page).waitFor(); // o menu só aparece depois de carregar a sessão
    const aba = menu(page).getByRole("button", { name: nome, exact: true });
    if (await aba.isVisible()) return aba.click();
    await menu(page).getByRole("button", { name: "Mais", exact: true }).click();
    await page.getByRole("dialog", { name: "Mais opções" }).getByRole("button", { name: nome, exact: true }).click();
};

export const abrirPagina = async (page: Page, nome: string) => {
    await page.goto("/");
    await page.getByRole("navigation", { name: "Navegação principal" }).waitFor();
    await irPara(page, nome);
    await page.getByRole("heading", { level: 1, name: nome }).waitFor();
    // espera gráficos (canvas do Chart.js) e fontes terminarem
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(300);
};

/** Elementos visíveis que passam da borda direita da tela (causa de rolagem lateral). */
export const elementosForaDaTela = (page: Page) =>
    page.evaluate(() => {
        const vw = document.documentElement.clientWidth;
        const out: string[] = [];
        const rolavel = (el: Element | null): boolean => {
            for (let p = el?.parentElement; p; p = p.parentElement) {
                const ox = getComputedStyle(p).overflowX;
                if ((ox === "auto" || ox === "scroll" || ox === "hidden") && p.scrollWidth > p.clientWidth) return true;
            }
            return false;
        };
        for (const el of Array.from(document.body.querySelectorAll("*"))) {
            const r = el.getBoundingClientRect();
            if (r.width === 0 || r.height === 0) continue;
            if (r.right > vw + 1 && !rolavel(el)) out.push(descrever(el, `direita=${Math.round(r.right)}px, tela=${vw}px`));
        }
        return out.slice(0, 15);

        function descrever(el: Element, extra: string) {
            const cls = typeof el.className === "string" ? el.className.split(" ").filter(Boolean).slice(0, 2).join(".") : "";
            const txt = (el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
            return `<${el.tagName.toLowerCase()}${cls ? "." + cls : ""}> "${txt}" (${extra})`;
        }
    });

/** Textos cortados: o conteúdo é maior que a caixa e a sobra fica escondida. */
export const textosCortados = (page: Page) =>
    page.evaluate(() => {
        const out: string[] = [];
        for (const el of Array.from(document.body.querySelectorAll<HTMLElement>("*"))) {
            if (el.closest(".p-hidden-accessible")) continue; // texto só para leitor de tela, escondido de propósito
            if (!el.childNodes.length || !Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent?.trim())) continue;
            const cs = getComputedStyle(el);
            const esconde = cs.overflowX === "hidden" || cs.overflowX === "clip" || cs.textOverflow === "ellipsis";
            if (esconde && el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 1) { // 1px: escondido de propósito (só leitor de tela)
                out.push(`<${el.tagName.toLowerCase()}> "${el.textContent!.trim().slice(0, 50)}" (${el.scrollWidth}px em ${el.clientWidth}px)`);
            }
        }
        return out;
    });

/** Alvos de toque menores que o recomendado (44×44 px, diretriz Apple/Google). */
export const alvosPequenos = (page: Page, minimo = 44) =>
    page.evaluate((min) => {
        const sel = "button, a[href], input, [role=button], [role=option], [role=checkbox], .p-dropdown, .p-checkbox";
        const out: string[] = [];
        for (const el of Array.from(document.querySelectorAll<HTMLElement>(sel))) {
            // peças internas do Dropdown (seta e campo só para leitor de tela): o alvo é a caixa inteira
            if (el.closest(".p-hidden-accessible") || (el.closest(".p-dropdown") && !el.matches(".p-dropdown"))) continue;
            // link dentro de uma frase: exceção "inline" da WCAG 2.5.8
            if (el.tagName === "A" && getComputedStyle(el).display === "inline" && (el.parentElement?.textContent ?? "").trim().length > (el.textContent ?? "").trim().length + 10) continue;
            const r = el.getBoundingClientRect();
            if (r.width === 0 || r.height === 0 || getComputedStyle(el).visibility === "hidden") continue;
            if (r.width < min || r.height < min) {
                const nome = el.getAttribute("aria-label") || el.textContent?.trim().slice(0, 30) || el.getAttribute("placeholder") || el.tagName;
                out.push(`"${nome}" ${Math.round(r.width)}×${Math.round(r.height)}px`);
            }
        }
        return Array.from(new Set(out));
    }, minimo);

/**
 * Cadastra (ou troca) a chave Pix pela janela "Cadastrar/Trocar chave Pix", aberta pelo botão da tela (Saque agora ou Configurações).
 * `tipo` é o rótulo da lista (CPF, CNPJ, E-mail, Celular, Chave aleatória).
 */
export const cadastrarChavePix = async (page: Page, tipo: string, chave: string, senha: string) => {
    await page.getByRole("button", { name: /^(Cadastrar chave Pix|Trocar chave Pix)/ }).first().click();
    const dialogo = page.getByRole("dialog", { name: /chave Pix/ });
    await dialogo.locator(".p-dropdown", { has: page.locator("#pix-tipo") }).click();
    await page.getByRole("option", { name: tipo, exact: true }).click();
    await dialogo.locator("#pix-chave").fill(chave);
    await dialogo.getByLabel("Sua senha").fill(senha);
    await dialogo.getByRole("button", { name: "Salvar chave" }).click();
    await expect(dialogo).toBeHidden();
};

/** Meus licenciados: abre a pasta de uma geração (se estiver fechada) e devolve a lista de pessoas dela. */
export const abrirGeracao = async (page: Page, g: number) => {
    const pasta = page.getByRole("button", { name: new RegExp(`^${g}ª geração`) });
    if ((await pasta.getAttribute("aria-expanded")) === "false") await pasta.click();
    return page.getByRole("list", { name: `Pessoas da ${g}ª geração` });
};
