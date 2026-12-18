import { defineConfig } from "@playwright/test";
import { PASTA_EMAILS } from "./tests/ui/emails";

/**
 * Testes de UX/UI: rodam o app no Microsoft Edge já instalado (sem baixar navegador)
 * em três tamanhos de tela. Rode com `npm run test:ui`.
 * Sobe uma API descartável (banco em memória, rede de demonstração) e o Vite apontando para ela.
 * Cada teste entra com uma persona (padrão: consultora Ana); veja tests/ui/personas.ts.
 */
export default defineConfig({
    testDir: "tests/ui",
    outputDir: "test-results",
    fullyParallel: true,
    workers: 2, // com mais abas ao mesmo tempo o Vite trava e a máquina fica sem memória
    globalSetup: "./tests/ui/global-setup.ts",
    timeout: 60_000,
    expect: { timeout: 10_000 },
    reporter: [["list"], ["html", { open: "never", outputFolder: "test-report" }]],
    use: {
        baseURL: "http://localhost:5180",
        channel: "msedge",
        locale: "pt-BR",
        screenshot: "only-on-failure",
        storageState: "test-results/.personas/consultor.json",
    },
    projects: [
        { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
        { name: "tablet", use: { viewport: { width: 834, height: 1112 }, hasTouch: true } },
        { name: "celular", use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } },
    ],
    webServer: [
        {
            command: "npm --prefix server run e2e",
            url: "http://127.0.0.1:3334/api/status",
            env: { PORT: "3334", APP_URL: "http://localhost:5180", E2E_EMAILS: PASTA_EMAILS },
            reuseExistingServer: false,
        },
        {
            command: "npx vite --port 5180 --strictPort",
            url: "http://localhost:5180",
            env: { API_URL: "http://127.0.0.1:3334" },
            reuseExistingServer: false,
        },
    ],
});
