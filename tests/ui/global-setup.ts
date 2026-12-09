import { request } from "@playwright/test";
import { estadoDe, PERSONAS, type Persona } from "./personas";

/** Entra uma vez com cada persona e guarda o cookie de sessão para os testes reaproveitarem. */
export default async function globalSetup() {
    for (const p of Object.keys(PERSONAS) as Persona[]) {
        const ctx = await request.newContext({ baseURL: "http://localhost:5180" });
        const r = await ctx.post("/api/auth/login", { data: PERSONAS[p] });
        if (!r.ok()) throw new Error(`Login da persona ${p} falhou: ${r.status()} ${await r.text()}`);
        await ctx.storageState({ path: estadoDe(p) });
        await ctx.dispose();
    }
}
