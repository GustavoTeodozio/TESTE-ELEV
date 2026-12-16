import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { alvosPequenos, elementosForaDaTela, menu } from "./helpers";
import { estadoDe, SEM_SESSAO } from "./personas";

const WCAG = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const axe = async (page: import("@playwright/test").Page) => {
  const r = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  return r.violations.map(
    (v) =>
      `[${v.impact}] ${v.id}: ${v.help} — ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`,
  );
};
const itensDoMenu = async (page: import("@playwright/test").Page) => {
  await page.goto("/");
  await menu(page).waitFor();
  // nome acessível (no celular a aba mostra um rótulo curto, ex.: "Rede", mas se chama "Rede completa")
  const nomesDe = (l: import("@playwright/test").Locator) =>
    l.evaluateAll((bs) =>
      bs.map((b) => {
        // texto sem os selos aria-hidden (ex.: "Em breve"), como o leitor de tela lê
        const copia = b.cloneNode(true) as HTMLElement;
        copia.querySelectorAll("[aria-hidden='true']").forEach((e) => e.remove());
        return (b.getAttribute("aria-label") || copia.textContent || "").trim();
      }),
    );
  const nomes = await nomesDe(menu(page).getByRole("button"));
  const mais = menu(page).getByRole("button", { name: "Mais", exact: true });
  if (await mais.isVisible()) {
    await mais.click();
    const folha = page.getByRole("dialog", { name: "Mais opções" });
    await folha.waitFor();
    nomes.push(...(await nomesDe(folha.getByRole("button"))));
    await page.keyboard.press("Escape");
  }
  return nomes;
};

test.describe("Investidor (perfil usuário)", () => {
  test.use({ storageState: estadoDe("usuario") });

  test("“Indique agora” no menu explica como virar consultor", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "o cartão do menu só aparece no computador");
    await page.goto("/");
    await menu(page).getByRole("button", { name: "Indique agora" }).click();
    const dialogo = page.getByRole("dialog", { name: "Indique e ganhe" });
    await expect(dialogo).toContainText("20% do rendimento");
    await expect(dialogo).toContainText("a conta precisa ser de consultor");
    expect(await axe(page)).toEqual([]);
    await dialogo.getByRole("button", { name: "Entendi" }).click();
    await expect(dialogo).toBeHidden();
  });

  test("menu não mostra Minha equipe", async ({ page }) => {
    const nomes = await itensDoMenu(page);
    expect(nomes).toContain("Meus investimentos");
    expect(nomes.join("|")).not.toMatch(/equipe/i);
  });

  test("abrir /equipe pela URL mostra acesso restrito e a API responde 403", async ({
    page,
  }, info) => {
    await page.goto("/equipe");
    await expect(
      page.getByRole("heading", { level: 1, name: "Acesso restrito" }),
    ).toBeVisible();
    await expect(page.getByRole("tree")).toHaveCount(0);
    await page.screenshot({
      path: `test-results/telas/${info.project.name}/equipe-bloqueada.png`,
      fullPage: true,
    });
    for (const rota of [
      "/api/equipe",
      "/api/equipe/links",
      "/api/equipe/comissoes",
    ]) {
      expect((await page.request.get(rota)).status(), rota).toBe(403);
    }
    expect((await page.request.get("/api/admin/solicitacoes")).status()).toBe(
      403,
    );
  });
});

test.describe("Consultora Ana (A) e consultor Bruno (B)", () => {
  test("A vê B no nível 1 e C no nível 2, e copia os dois links", async ({
    page,
    context,
  }, info) => {
    await page.goto("/equipe");
    await expect(
      page.getByRole("heading", { level: 1, name: "Minha equipe" }),
    ).toBeVisible();
    const arvore = page.getByRole("tree", { name: "Sua rede" });
    const bruno = arvore
      .getByRole("treeitem")
      .filter({ hasText: "Bruno Barreto" })
      .first();
    await expect(bruno).toContainText("Nível 1");
    const carla = arvore
      .getByRole("treeitem")
      .filter({ hasText: "Carla Campos" })
      .first();
    await expect(carla).toContainText("Nível 2");
    // fecha e abre a subárvore de Bruno
    await page
      .getByRole("button", { name: "Fechar indicados de Bruno Barreto" })
      .click();
    await expect(arvore).not.toContainText("Carla Campos");
    await page
      .getByRole("button", { name: "Abrir indicados de Bruno Barreto" })
      .click();
    await expect(arvore).toContainText("Carla Campos");

    // um link só: quem abre escolhe investir ou ser consultor
    await expect(
      page.getByRole("textbox", { name: "Link de indicação" }),
    ).toHaveValue(/\/convite\/[\w-]+$/);
    await expect(
      page.getByRole("textbox", { name: /Convidar consultor|Indicar investidor/ }),
    ).toHaveCount(0);
    if (info.project.name === "desktop") {
      await context.grantPermissions(["clipboard-read", "clipboard-write"]);
      // o cartão da página e o atalho do menu lateral copiam o mesmo link
      const principal = page.getByRole("main");
      await principal.getByRole("button", { name: "Copiar link" }).click();
      await expect(principal.getByRole("button", { name: "Copiado" })).toBeVisible();
      const lateral = menu(page);
      await lateral.getByRole("button", { name: "Copiar link" }).click();
      await expect(lateral.getByRole("button", { name: "Copiado" })).toBeVisible();
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
        await page.getByRole("textbox", { name: "Link de indicação" }).inputValue(),
      );
    }
    // rede mostra só nome, nível e status: nada de CPF ou e-mail
    await expect(arvore).not.toContainText("@");
    expect(await axe(page)).toEqual([]);
    await page.screenshot({
      path: `test-results/telas/${info.project.name}/minha-equipe.png`,
      fullPage: true,
    });
  });

  test.describe("B", () => {
    test.use({ storageState: estadoDe("consultorB") });
    test("para B, C é nível 1 e A não aparece", async ({ page }) => {
      await page.goto("/equipe");
      const arvore = page.getByRole("tree", { name: "Sua rede" });
      await expect(
        arvore.getByRole("treeitem").filter({ hasText: "Carla Campos" }),
      ).toContainText("Nível 1");
      await expect(arvore).not.toContainText("Ana Albuquerque");
    });

    test("links mostram a validade; gerar novo link invalida o anterior", async ({
      page,
    }, info) => {
      test.skip(
        info.project.name !== "desktop",
        "muda os links de Bruno: roda uma vez só",
      );
      await page.goto("/equipe");
      const campo = page.getByRole("textbox", { name: "Link de indicação" });
      await expect(campo).toHaveValue(/\/convite\//);
      await expect(
        page.getByText(/^Válido até \d{2}\/\d{2}\/\d{4}$/).first(),
      ).toBeVisible();
      const antigo = await campo.inputValue();
      page.once("dialog", (d) => d.accept());
      await page
        .getByRole("button", { name: "Gerar novo link: Link de indicação" })
        .click();
      await expect(campo).not.toHaveValue(antigo);
      const novo = await campo.inputValue();
      expect(
        (
          await page.request.get(
            `/api/convites/${antigo.split("/convite/")[1]}`,
          )
        ).status(),
      ).toBe(404);
      expect(
        (
          await page.request.get(`/api/convites/${novo.split("/convite/")[1]}`)
        ).status(),
      ).toBe(200);
    });
  });

  test("consultor não abre a área administrativa", async ({ page }) => {
    await page.goto("/admin/cadastros");
    await expect(
      page.getByRole("heading", { level: 1, name: "Acesso restrito" }),
    ).toBeVisible();
  });
});

test.describe("Convite público", () => {
  test.use({ storageState: SEM_SESSAO });

  test("link inválido avisa e não mostra o formulário", async ({ page }) => {
    await page.goto("/convite/nao-existe");
    await expect(
      page.getByRole("heading", { name: "Convite indisponível" }),
    ).toBeVisible();
    await expect(page.getByLabel("CPF", { exact: true })).toHaveCount(0);
  });

  test("cadastro pelo link de Ana valida no servidor e gera solicitação pendente", async ({
    page,
    browser,
  }, info) => {
    // pega o link real da Ana
    const ana = await browser.newContext({
      storageState: estadoDe("consultor"),
    });
    const links = await (
      await ana.request.get("http://localhost:5180/api/equipe/links")
    ).json();
    await ana.close();
    const caminho = new URL(links.link).pathname;

    await page.goto(caminho);
    await expect(
      page.getByRole("heading", { level: 1, name: "Crie sua conta ELEV" }),
    ).toBeVisible();
    // sem escolher investir ou ser consultor, não envia
    await page.getByRole("button", { name: "Enviar cadastro" }).click();
    await expect(page.locator("#convite-escolha-erro")).toHaveText(
      "Escolha se você quer investir ou ser consultor.",
    );
    await page.getByRole("radio", { name: /Quero investir/ }).check();
    await expect(page.getByRole("radio", { name: /Quero investir/ })).toBeChecked();
    await expect(page.locator("#convite-escolha-erro")).toHaveCount(0);
    await expect(
      page.getByText("Ana Albuquerque será seu consultor"),
    ).toBeVisible();
    await expect(page.getByText("Ana Albuquerque").first()).toBeVisible();
    expect(await axe(page)).toEqual([]);
    expect(await elementosForaDaTela(page), "elementos saindo da tela").toEqual(
      [],
    );
    if (info.project.name !== "desktop")
      expect(await alvosPequenos(page), "alvos de toque").toEqual([]);

    // CPF inválido: o servidor recusa e aponta o campo
    await page
      .getByLabel("Nome completo", { exact: true })
      .fill("Teste Interface");
    await page.getByLabel("CPF", { exact: true }).fill("111.111.111-11");
    await page.getByRole("button", { name: "Enviar cadastro" }).click();
    await expect(page.locator("#convite-cpf")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    await expect(page.locator("#convite-documento")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    await page.screenshot({
      path: `test-results/telas/${info.project.name}/convite-erros.png`,
      fullPage: true,
    });

    const n =
      { desktop: "1", tablet: "2", celular: "3" }[info.project.name] ?? "9";
    const base = `90${n}12345`.padEnd(9, "0").slice(0, 9);
    const dv = (b: string) => {
      const d = b.split("").map(Number);
      const calc = (len: number) => {
        const s = d
          .slice(0, len)
          .reduce((acc, x, i) => acc + x * (len + 1 - i), 0);
        const r = (s * 10) % 11;
        return r === 10 ? 0 : r;
      };
      d.push(calc(9));
      d.push(calc(10));
      return d.join("");
    };
    await page.getByLabel("CPF", { exact: true }).fill(dv(base));
    await page
      .getByLabel("Data de nascimento", { exact: true })
      .fill("1991-03-04");
    await page
      .getByLabel("E-mail", { exact: true })
      .fill(`interface-${info.project.name}@elev.demo`);
    await page.getByLabel("CEP", { exact: true }).fill("01310100");
    await page.getByLabel("Endereço (rua, avenida…)").fill("Avenida Paulista");
    await page.getByLabel("Número", { exact: true }).fill("1000");
    await page.getByLabel("Bairro", { exact: true }).fill("Bela Vista");
    await page.getByLabel("Cidade", { exact: true }).fill("São Paulo");
    await page
      .locator(".p-dropdown", { has: page.locator("#convite-uf") })
      .click();
    await page.getByRole("option", { name: "SP", exact: true }).click();
    await page.locator("#convite-documento").setInputFiles({
      name: "rg.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "89504E470D0A1A0A0000000D4948445200000001000000010806000000",
        "hex",
      ),
    });
    // sem o aceite do aviso de privacidade o servidor recusa
    await page.getByRole("button", { name: "Enviar cadastro" }).click();
    await expect(page.locator("#convite-aceite-erro")).toHaveText(
      "Para enviar, leia e aceite o aviso de privacidade.",
    );
    await expect(page.locator("#convite-aceite")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    await expect(
      page.getByRole("link", { name: "aviso de privacidade" }),
    ).toHaveAttribute("href", "/privacidade");
    await page.getByText("e autorizo o tratamento dos meus dados").click();
    await page.getByRole("button", { name: "Enviar cadastro" }).click();
    await expect(
      page.getByRole("heading", { name: "Cadastro enviado" }),
    ).toBeVisible();
    await expect(page.getByText(/Protocolo/)).toBeVisible();
  });

  test("aviso de privacidade abre sem login e passa no axe", async ({
    page,
  }, info) => {
    await page.goto("/privacidade");
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Aviso de privacidade do cadastro",
      }),
    ).toBeVisible();
    expect(await axe(page)).toEqual([]);
    expect(await elementosForaDaTela(page)).toEqual([]);
    await page.screenshot({
      path: `test-results/telas/${info.project.name}/privacidade.png`,
      fullPage: true,
    });
  });
});

test.describe("Administrador", () => {
  test.use({ storageState: estadoDe("admin") });

  for (const [rota, titulo] of [
    ["/admin/cadastros", "Cadastros"],
    ["/admin/comissoes", "Comissões"],
    ["/equipe", "Rede completa"],
  ] as const) {
    test(`${titulo}: cabe na tela, alvos de toque e acessibilidade`, async ({
      page,
    }, info) => {
      await page.goto(rota);
      await expect(
        page.getByRole("heading", { level: 1, name: titulo }),
      ).toBeVisible();
      await page.waitForLoadState("networkidle");
      expect(
        await elementosForaDaTela(page),
        "elementos saindo da tela",
      ).toEqual([]);
      if (info.project.name !== "desktop")
        expect(await alvosPequenos(page), "alvos de toque").toEqual([]);
      expect(await axe(page)).toEqual([]);
      await page.screenshot({
        path: `test-results/telas/${info.project.name}/admin-${rota.split("/").pop()}.png`,
        fullPage: true,
      });
    });
  }

  test("menu de admin: administração primeiro e também a área do investidor", async ({
    page,
  }) => {
    const nomes = await itensDoMenu(page);
    expect(nomes.slice(0, 3)).toEqual([
      "Cadastros",
      "Rede completa",
      "Comissões",
    ]);
    expect(nomes).toEqual(
      expect.arrayContaining([
        "Visão geral",
        "Meus investimentos",
        "Rentabilidade",
        "Assistente IA",
        "Extratos",
      ]),
    );
    expect(nomes).not.toContain("Minha equipe");
  });

  test("novo administrador: só nome, e-mail e senha; ele já entra", async ({
    page,
    browser,
  }, info) => {
    const email = `admin.novo.${info.project.name}@teste.local`;
    const senha = "senha-do-novo-admin";
    await page.goto("/admin/cadastros");
    await page.getByRole("tab", { name: /Contas/ }).click();
    await page.getByRole("button", { name: "Nova conta" }).click();
    const dialogo = page.getByRole("dialog", { name: "Nova conta" });
    await dialogo.getByRole("button", { name: "Administrador" }).click();

    // só os três campos: nada de CPF, endereço, documento ou indicador
    await expect(dialogo.getByLabel("Nome completo")).toBeVisible();
    await expect(dialogo.getByLabel("CPF")).toHaveCount(0);
    await expect(dialogo.getByText("Documento", { exact: false })).toHaveCount(0);
    expect(await axe(page)).toEqual([]);
    await page.screenshot({
      path: `test-results/telas/${info.project.name}/admin-novo-administrador.png`,
      fullPage: true,
    });

    await dialogo.getByLabel("Nome completo").fill("Nina Administradora");
    await dialogo.getByLabel("E-mail").fill(email);
    await dialogo.getByLabel("Senha").fill(senha);
    await dialogo.getByRole("button", { name: "Criar administrador" }).click();
    await expect(dialogo.getByRole("status")).toContainText(email);

    const novo = await browser.newContext({ storageState: SEM_SESSAO });
    const p2 = await novo.newPage();
    await p2.goto("/login");
    await p2.getByLabel("E-mail").fill(email);
    await p2.locator("#login-senha").fill(senha);
    await p2.getByRole("button", { name: "Entrar" }).click();
    await expect(
      p2.getByRole("heading", { level: 1, name: "Cadastros" }),
    ).toBeVisible();
    await novo.close();
  });

  test("admin abre a Visão geral com o aviso de prévia da área do investidor", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(
      page.getByRole("heading", { level: 1, name: "Visão geral" }),
    ).toBeVisible();
    await expect(
      page.getByRole("note").filter({ hasText: "área do investidor" }),
    ).toBeVisible();
    expect(await axe(page)).toEqual([]);
    await page.screenshot({
      path: `test-results/telas/${test.info().project.name}/admin-visao-geral.png`,
    });
  });

  test("aprova Paula: conta ativa, vínculo com Ana e link de senha; aprovar de novo não duplica", async ({
    page,
  }, info) => {
    test.skip(
      info.project.name !== "desktop",
      "muda dados compartilhados: roda uma vez só",
    );
    await page.goto("/admin/cadastros");
    await expect(
      page.getByRole("heading", { level: 1, name: "Cadastros" }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Analisar cadastro de Paula Pendente" })
      .click();
    const dialogo = page.getByRole("dialog", {
      name: "Cadastro de Paula Pendente",
    });
    await expect(dialogo).toContainText("777.000.333");
    await expect(dialogo).toContainText("Ana Albuquerque");
    expect(await axe(page)).toEqual([]);
    await page.screenshot({
      path: `test-results/telas/${info.project.name}/admin-analise.png`,
    });

    await dialogo.getByRole("button", { name: "Aprovar", exact: true }).click();
    await expect(dialogo).toContainText(
      "Conta ativada, vinculada a Ana Albuquerque.",
    );
    await expect(
      dialogo.getByLabel(/Link para a pessoa criar a senha/),
    ).toHaveValue(/\/definir-senha\?token=/);
    // envio do acesso: WhatsApp com a mensagem pronta e e-mail endereçado à pessoa, ambos com o link
    const envio = dialogo.getByRole("group", { name: "Enviar o acesso" });
    const whats = await envio.getByRole("link", { name: "Enviar por WhatsApp" }).getAttribute("href");
    expect(decodeURIComponent(whats!)).toMatch(/^https:\/\/wa\.me\/\?text=Olá, Paula! .*\/definir-senha\?token=/);
    const mail = await envio.getByRole("link", { name: "Enviar por e-mail" }).getAttribute("href");
    expect(mail).toMatch(/^mailto:paula%40elev\.demo\?subject=/);
    expect(decodeURIComponent(mail!)).toContain("/definir-senha?token=");
    await dialogo.getByRole("button", { name: "Aprovar de novo" }).click();
    await expect(dialogo).toContainText(
      "Já estava aprovada: mesma conta e mesmo vínculo",
    );
    await page.keyboard.press("Escape");

    await page.getByRole("tab", { name: "Contas" }).click();
    const linhas = page.getByRole("row").filter({ hasText: "paula@elev.demo" });
    await expect(linhas).toHaveCount(1);
    await expect(linhas).toContainText("Ana Albuquerque");
  });

  test("documento só abre para admin", async ({ page, browser }) => {
    const sols = await (
      await page.request.get("/api/admin/solicitacoes?status=todas")
    ).json();
    const docId = sols.itens[0].documentoId as string;
    expect(
      (await page.request.get(`/api/admin/documentos/${docId}`)).status(),
    ).toBe(200);
    for (const p of ["consultor", "usuario"] as const) {
      const ctx = await browser.newContext({ storageState: estadoDe(p) });
      expect(
        (
          await ctx.request.get(
            `http://localhost:5180/api/admin/documentos/${docId}`,
          )
        ).status(),
        p,
      ).toBe(403);
      await ctx.close();
    }
  });

  test("comissões dos 3 cenários (21.200, 17.600 e 12.200) na tela", async ({
    page,
  }, info) => {
    await page.goto("/admin/comissoes");
    await expect(
      page.getByRole("heading", { level: 1, name: "Comissões" }),
    ).toBeVisible();
    // a distribuição mostra um aporte por vez: escolhe-se na tabela "Aportes registrados"
    const cartao = (nome: string) =>
      page.getByRole("region", { name: `Distribuição: ${nome} • R$ 100.000,00` });
    const abrir = (nome: string) =>
      page
        .getByRole("button", { name: `Ver distribuição do aporte de ${nome} • R$ 100.000,00` })
        .click();
    await expect(page.getByRole("region", { name: "Aportes registrados", exact: true })).toContainText("Igor Investidor");
    await abrir("Igor Investidor");
    // Igor (captador Carla; ascendentes Bruno e Ana), sobre o rendimento de R$ 3.000/mês:
    // Carla 5.000 + 12 × 600 = 12.200; Bruno 12 × 450 = 5.400; Ana 12 × 300 = 3.600
    await expect(cartao("Igor Investidor")).toContainText(
      "Total da rede: R$ 21.200,00",
    );
    await expect(cartao("Igor Investidor")).toContainText("R$ 12.200,00");
    await expect(cartao("Igor Investidor")).toContainText("R$ 5.400,00");
    await expect(cartao("Igor Investidor")).toContainText("R$ 3.600,00");
    // a taxa aparece como fatia do rendimento, não como % a.m. do principal
    for (const taxa of [
      "5% + 20% do rendimento",
      "15% do rendimento",
      "10% do rendimento",
    ]) {
      await expect(cartao("Igor Investidor")).toContainText(taxa);
    }
    await expect(cartao("Igor Investidor")).not.toContainText("0,60%");
    // Ivo (captador Bruno; só Ana acima)
    await abrir("Ivo Investidor");
    await expect(cartao("Ivo Investidor")).toContainText(
      "Total da rede: R$ 17.600,00",
    );
    // Iara (captadora Ana, sem ascendentes)
    await abrir("Iara Investidora");
    await expect(cartao("Iara Investidora")).toContainText(
      "Total da rede: R$ 12.200,00",
    );
    // investidor: 36.000 de rendimento (12 × 3%) + 100.000 de principal
    await abrir("Igor Investidor");
    await expect(cartao("Igor Investidor")).toContainText(
      "R$ 36.000,00 de rendimento + R$ 100.000,00 de principal = R$ 136.000,00",
    );
    await page.screenshot({
      path: `test-results/telas/${info.project.name}/admin-comissoes.png`,
      fullPage: true,
    });
  });
});

/** CPF com dígitos verificadores válidos a partir de 9 dígitos. */
const cpfValido = (base: string) => {
  const d = base.split("").map(Number);
  const calc = (len: number) => {
    const s = d.slice(0, len).reduce((acc, x, i) => acc + x * (len + 1 - i), 0);
    const r = (s * 10) % 11;
    return r === 10 ? 0 : r;
  };
  d.push(calc(9));
  d.push(calc(10));
  return d.join("");
};

test.describe("Link geral da ELEV", () => {
  test.describe("público", () => {
    test.use({ storageState: SEM_SESSAO });
    test("página pública do link único da ELEV: a pessoa escolhe, cabe na tela e passa no axe", async ({
      page,
      browser,
    }, info) => {
      const admin = await browser.newContext({
        storageState: estadoDe("admin"),
      });
      const links = await (
        await admin.request.get("http://localhost:5180/api/admin/links-gerais")
      ).json();
      await admin.close();

      await page.goto(new URL(links.unico.link).pathname);
      await expect(
        page.getByRole("heading", { level: 1, name: "Crie sua conta ELEV" }),
      ).toBeVisible();
      await expect(page.locator(".elev-acesso-selo")).toHaveText("Cadastro na ELEV");
      await page.getByRole("radio", { name: /Quero ser consultor/ }).check();
      await expect(page.getByRole("radio", { name: /Quero ser consultor/ })).toBeChecked();
      await page.getByRole("radio", { name: /Quero investir/ }).check();
      await expect(page.getByRole("radio", { name: /Quero investir/ })).toBeChecked();
      await expect(page.getByText("convidado(a) por")).toHaveCount(0);
      expect(await axe(page)).toEqual([]);
      expect(
        await elementosForaDaTela(page),
        "elementos saindo da tela",
      ).toEqual([]);
      if (info.project.name !== "desktop")
        expect(await alvosPequenos(page), "alvos de toque").toEqual([]);
      await page.screenshot({
        path: `test-results/telas/${info.project.name}/link-geral.png`,
        fullPage: true,
      });
    });
  });

  test.describe("admin", () => {
    test.use({ storageState: estadoDe("admin") });

    test("copia o link único, pessoa escolhe investir e o admin aprova escolhendo o captador", async ({
      page,
      browser,
    }, info) => {
      test.skip(
        info.project.name !== "desktop",
        "cria cadastro e troca o link geral: roda uma vez só",
      );
      await page.goto("/admin/cadastros");
      // o link geral fica no botão "Links de cadastro" do cabeçalho
      await page.getByRole("button", { name: "Links de cadastro" }).click();
      const dialogoLinks = page.getByRole("dialog", { name: "Links de cadastro" });
      const campo = dialogoLinks.getByRole("textbox", {
        name: "Link de cadastro da ELEV",
      });
      await expect(campo).toHaveValue(/\/convite\/[\w-]+$/);
      await expect(
        page.getByText(/^Válido até \d{2}\/\d{2}\/\d{4}$/),
      ).toHaveCount(1);
      const link = await campo.inputValue();
      expect(await axe(page)).toEqual([]);
      await page.keyboard.press("Escape");

      // cadastro anônimo pelo link de investidores
      const anon = await browser.newContext({ storageState: SEM_SESSAO });
      const pub = await anon.newPage();
      await pub.goto(new URL(link).pathname);
      await pub
        .getByLabel("Nome completo", { exact: true })
        .fill("Gabriel Geral");
      await pub.getByLabel("CPF", { exact: true }).fill(cpfValido("931245678"));
      await pub
        .getByLabel("Data de nascimento", { exact: true })
        .fill("1990-05-06");
      await pub
        .getByLabel("E-mail", { exact: true })
        .fill("gabriel.geral@elev.demo");
      await pub.getByLabel("CEP", { exact: true }).fill("01310100");
      await pub.getByLabel("Endereço (rua, avenida…)").fill("Avenida Paulista");
      await pub.getByLabel("Número", { exact: true }).fill("10");
      await pub.getByLabel("Bairro", { exact: true }).fill("Bela Vista");
      await pub.getByLabel("Cidade", { exact: true }).fill("São Paulo");
      await pub
        .locator(".p-dropdown", { has: pub.locator("#convite-uf") })
        .click();
      await pub.getByRole("option", { name: "SP", exact: true }).click();
      await pub.locator("#convite-documento").setInputFiles({
        name: "rg.png",
        mimeType: "image/png",
        buffer: Buffer.from(
          "89504E470D0A1A0A0000000D4948445200000001000000010806000000",
          "hex",
        ),
      });
      await pub.getByText("e autorizo o tratamento dos meus dados").click();
      await pub.getByRole("radio", { name: /Quero investir/ }).check();
      await pub.getByRole("button", { name: "Enviar cadastro" }).click();
      await expect(
        pub.getByRole("heading", { name: "Cadastro enviado" }),
      ).toBeVisible();
      await anon.close();

      // aparece em Solicitações já ligado ao admin; na análise o admin pode passar para o Bruno
      await page.reload();
      const linha = page.getByRole("row").filter({ hasText: "Gabriel Geral" });
      await expect(linha).toContainText("Link geral da ELEV");
      await expect(linha).toContainText("Investidor");
      await linha
        .getByRole("button", { name: "Analisar cadastro de Gabriel Geral" })
        .click();
      const dialogo = page.getByRole("dialog", {
        name: "Cadastro de Gabriel Geral",
      });
      await expect(dialogo).toContainText("Cadastro de investidores (ELEV)");
      // consultor é opcional: sem escolher, o investidor fica com o admin dono do link (que recebe a comissão)
      await expect(
        dialogo.getByLabel("Passar para um consultor (opcional)"),
      ).toBeVisible();
      await expect(dialogo).toContainText(/Fica com .+ \(admin\)/);
      await expect(
        dialogo.getByRole("button", { name: "Aprovar", exact: true }),
      ).toBeEnabled();
      await dialogo
        .locator(".p-dropdown", { has: page.locator("#aprovacao-indicador") })
        .click();
      await page.getByRole("option", { name: "Bruno Barreto" }).click();
      await expect(page.getByRole("listbox")).toHaveCount(0);
      expect(await axe(page)).toEqual([]);
      await page.screenshot({
        path: `test-results/telas/${info.project.name}/admin-analise-link-geral.png`,
      });
      await dialogo
        .getByRole("button", { name: "Aprovar", exact: true })
        .click();
      await expect(dialogo).toContainText(
        "Conta ativada, vinculada a Bruno Barreto.",
      );
      await expect(
        dialogo.getByLabel(/Link para a pessoa criar a senha/),
      ).toHaveValue(/\/definir-senha\?token=/);
      await page.keyboard.press("Escape");

      await page.getByRole("tab", { name: "Contas" }).click();
      await expect(
        page.getByRole("row").filter({ hasText: "gabriel.geral@elev.demo" }),
      ).toContainText("Bruno Barreto");

      // gerar novo link único invalida o anterior
      await page.getByRole("button", { name: "Links de cadastro" }).click();
      page.once("dialog", (d) => d.accept());
      await page
        .getByRole("button", {
          name: "Gerar novo link: Link de cadastro da ELEV",
        })
        .click();
      await expect(campo).not.toHaveValue(link);
      expect(
        (
          await page.request.get(`/api/convites/${link.split("/convite/")[1]}`)
        ).status(),
      ).toBe(404);
      expect(
        (
          await page.request.get(
            `/api/convites/${(await campo.inputValue()).split("/convite/")[1]}`,
          )
        ).status(),
      ).toBe(200);
    });
  });
});
