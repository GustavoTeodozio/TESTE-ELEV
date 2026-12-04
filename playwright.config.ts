import { defineConfig } from "@playwright/test";

/**
 * Testes de UX/UI: rodam o app no Microsoft Edge já instalado (sem baixar navegador)
 * em três tamanhos de tela. Rode com `npm run test:ui`.
 */
export default defineConfig({
    testDir: "tests/ui",
    outputDir: "test-results",
    fullyParallel: true,
    workers: 4, // o servidor do Vite trava com muitas abas abrindo ao mesmo tempo
    timeout: 60_000,
    expect: { timeout: 10_000 },
    reporter: [["list"], ["html", { open: "never", outputFolder: "test-report" }]],
    use: {
        baseURL: "http://localhost:5180",
        channel: "msedge",
        locale: "pt-BR",
        screenshot: "only-on-failure",
    },
    projects: [
        { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
        { name: "tablet", use: { viewport: { width: 834, height: 1112 }, hasTouch: true } },
        { name: "celular", use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } },
    ],
    webServer: {
        command: "npm run dev -- --port 5180 --strictPort",
        url: "http://localhost:5180",
        reuseExistingServer: true,
    },
});
