/** Contas da rede de demonstração montada pela API de testes (server/src/scripts/e2e.ts). */
export const PERSONAS = {
    admin: { email: "admin@elev.demo", senha: "admin-demo-2026" },
    consultor: { email: "ana@elev.demo", senha: "demo12345" }, // Ana (A) → Bruno (B) → Carla (C)
    consultorB: { email: "bruno@elev.demo", senha: "demo12345" },
    usuario: { email: "igor@elev.demo", senha: "demo12345" }, // investidor indicado por Carla
    usuarioSaque: { email: "ivo@elev.demo", senha: "demo12345" }, // investidor de Bruno, com rendimento creditado para sacar
} as const;
export type Persona = keyof typeof PERSONAS;

export const estadoDe = (p: Persona) => `test-results/.personas/${p}.json`;
export const SEM_SESSAO = { cookies: [], origins: [] };
