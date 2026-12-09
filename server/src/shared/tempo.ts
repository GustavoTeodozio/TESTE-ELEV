export const agoraIso = () => new Date().toISOString();
export const daquiHoras = (horas: number) => new Date(Date.now() + horas * 3_600_000).toISOString();

/** Data "AAAA-MM-DD" (sem fuso) a partir de ano, mês (1–12) e dia. */
const iso = (a: number, m: number, d: number) => `${a}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

export const dataValida = (v: string) => {
    const [a, m, d] = v.split("-").map(Number);
    if (!a || !m || !d) return false;
    const dt = new Date(Date.UTC(a, m - 1, d));
    return dt.getUTCFullYear() === a && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
};

export const hojeIso = () => new Date().toISOString().slice(0, 10);

/** Soma meses sem "transbordar": 31/08 + 6 meses = 28/02 (ou 29/02), não 03/03. */
export const somarMeses = (data: string, meses: number) => {
    const [a, m, d] = data.split("-").map(Number) as [number, number, number];
    const alvo = new Date(Date.UTC(a, m - 1 + meses, 1));
    const ultimoDia = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)).getUTCDate();
    return iso(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, Math.min(d, ultimoDia));
};
