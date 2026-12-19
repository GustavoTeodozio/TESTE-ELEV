import Fastify from "fastify";
import { describe, expect, it } from "vitest";
import { proxyConfiavel, REDES_INTERNAS } from "../src/app";
import { carregarConfig } from "../src/config";

/** O IP que a API enxerga para um pedido que chega por `remoto` com o X-Forwarded-For dado. */
const ipVisto = async (trustProxy: boolean | string, remoto: string, xff?: string) => {
    const app = Fastify({ trustProxy });
    app.get("/ip", async (req) => ({ ip: req.ip }));
    const r = await app.inject({ method: "GET", url: "/ip", remoteAddress: remoto, headers: xff ? { "x-forwarded-for": xff } : {} });
    await app.close();
    return r.json().ip as string;
};

describe("Proxy: cada pessoa com o próprio IP atrás do Easypanel", () => {
    it("TRUST_PROXY=auto: redes internas em produção, nenhuma fora dela", () => {
        expect(proxyConfiavel(carregarConfig({ NODE_ENV: "test" }))).toBe(false);
        expect(proxyConfiavel({ ...carregarConfig({ NODE_ENV: "test" }), NODE_ENV: "production" })).toBe(REDES_INTERNAS);
        expect(proxyConfiavel(carregarConfig({ NODE_ENV: "test", TRUST_PROXY: "false" }))).toBe(false);
    });

    it("atrás do proxy do Easypanel e do nginx, a API vê o IP de quem acessa", async () => {
        // usuário → proxy do Easypanel (10.0.1.2) → nginx (172.18.0.3) → API
        expect(await ipVisto(REDES_INTERNAS, "172.18.0.3", "200.150.10.20, 10.0.1.2")).toBe("200.150.10.20");
        expect(await ipVisto(REDES_INTERNAS, "172.18.0.3", "189.4.5.6, 10.0.1.2")).toBe("189.4.5.6");
    });

    it("IP forjado no cabeçalho não engana: vale o último endereço de fora da rede interna", async () => {
        expect(await ipVisto(REDES_INTERNAS, "172.18.0.3", "1.1.1.1, 200.150.10.20, 10.0.1.2")).toBe("200.150.10.20");
        // pedido direto da internet com cabeçalho inventado: o cabeçalho é ignorado
        expect(await ipVisto(REDES_INTERNAS, "200.150.10.20", "10.9.9.9")).toBe("200.150.10.20");
    });

    it("com false atrás de proxy, todos ficariam com o IP do nginx (o problema que o 'auto' evita)", async () => {
        expect(await ipVisto(false, "172.18.0.3", "200.150.10.20, 10.0.1.2")).toBe("172.18.0.3");
    });
});
