import type { ReactNode } from "react";

/** Ícones de traço dos lotes da carteira (ouro, veículos, maquinário, imóveis), na cor do texto atual. */
const DESENHOS: Record<string, ReactNode> = {
    AU: (
        <>
            <path d="M2 21l1.6-5h7.2l1.6 5z" />
            <path d="M12 21l1.6-5h7.2l1.6 5z" />
            <path d="M7 14l1.6-5h7.2l1.6 5z" />
            <path d="M19.5 3v3M18 4.5h3" />
        </>
    ),
    AUTO: (
        <>
            <path d="M5 17H3v-4l2.5-5h9l4 5H21a1 1 0 0 1 1 1v3h-2" />
            <path d="M9 17h6" />
            <circle cx="7" cy="17" r="2" />
            <circle cx="17" cy="17" r="2" />
            <path d="M3.5 13h17M11 8v5" />
        </>
    ),
    MOBI: (
        <>
            <rect x="2" y="16" width="12" height="5" rx="2.5" />
            <path d="M3.5 16v-5h5.5l2 5" />
            <path d="M9 11l6-6.5 5.5 5" />
            <path d="M20.5 9.5v4h-3.5" />
        </>
    ),
    IMB: (
        <>
            <path d="M3 21h18" />
            <path d="M5 21V8l7-5 7 5v13" />
            <path d="M9 11h1M14 11h1M9 15h1M14 15h1" />
            <path d="M10.5 21v-3h3v3" />
        </>
    ),
};

/** Sigla do lote a partir do código ("LOTE AUTO 1226" → "AUTO"). */
export const siglaDoLote = (lote: string) => lote.split(/\s+/)[1] ?? "";

export const LoteIcone = ({
    lote,
    tamanho = 22,
}: {
    lote: string;
    tamanho?: number;
}) => {
    const desenho = DESENHOS[siglaDoLote(lote)];
    if (!desenho) return null;
    return (
        <svg
            width={tamanho}
            height={tamanho}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            {desenho}
        </svg>
    );
};
