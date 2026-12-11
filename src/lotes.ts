import { api } from "./api/cliente";
import { useApi } from "./api/useApi";

/** Lotes da carteira coletiva (abertos pelo administrador em "Lotes da carteira"). */
export type TipoLote = "AU" | "AUTO" | "MOBI" | "IMB";
export type Lote = { id: string; tipo: TipoLote; rotulo: string; ciclo: string; codigo: string; descricao: string | null; percentualBps: number; status: "aberto" | "fechado" };

/** Nome e cor de cada tipo de ativo (cores em elev-tema.css). */
export const TIPOS_LOTE: Record<TipoLote, { rotulo: string; cor: string }> = {
    AU: { rotulo: "Ouro", cor: "var(--elev-lote-au)" },
    AUTO: { rotulo: "Veículos", cor: "var(--elev-lote-auto)" },
    MOBI: { rotulo: "Maquinário", cor: "var(--elev-lote-mobi)" },
    IMB: { rotulo: "Imóveis", cor: "var(--elev-lote-imb)" },
};

/** "2026-12" → "12/2026" */
export const cicloBr = (ciclo: string) => `${ciclo.slice(5, 7)}/${ciclo.slice(0, 4)}`;
/** Pontos-base → "30%" (ou "12,5%") */
export const pctLote = (bps: number) => `${(bps / 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;

/** Carteira do ciclo vigente (vazia enquanto os lotes abertos não somam 100%). */
export const useCarteira = () => {
    const r = useApi(() => api<{ ciclo: string | null; lotes: Lote[] }>("GET", "/carteira"));
    return { ciclo: r.dados?.ciclo ?? null, lotes: r.dados?.lotes ?? [], carregando: r.carregando, erro: r.erro };
};
