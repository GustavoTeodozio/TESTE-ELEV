import { expect, test } from "@playwright/test";
import { estadoDe } from "./personas";

/** Regressão: em notebooks (tela baixa) o menu espremia "Configurações" e "Sair" até sumirem. */
for (const p of ["admin", "consultor", "usuario"] as const)
  test.describe(p, () => {
    test.use({ storageState: estadoDe(p) });
    for (const [w, h] of [
      [1280, 680],
      [1366, 768],
      [1920, 1080],
    ] as const)
      test(`Sair e Configurações à vista em ${w}x${h}`, async ({
        page,
      }, info) => {
        test.skip(
          info.project.name !== "desktop",
          "menu lateral só existe no desktop",
        );
        await page.setViewportSize({ width: w, height: h });
        await page.goto(p === "admin" ? "/admin/cadastros" : "/");
        const sair = page.getByRole("button", { name: "Sair" }).first();
        await expect(sair).toBeInViewport({ ratio: 1 });
        await expect(
          page.getByRole("button", { name: "Configurações" }).first(),
        ).toBeInViewport({ ratio: 1 });
        const b = await sair.boundingBox();
        expect(b!.height).toBeGreaterThan(30);
      });
  });
