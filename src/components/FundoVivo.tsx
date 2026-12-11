/**
 * Fundo animado das telas internas: brilhos dourado, verde e cobre flutuando devagar,
 * pó de ouro subindo e um reflexo de luz atravessando a tela.
 * Só CSS (transform e opacity), fica atrás de tudo e não recebe cliques.
 * Quem ativou "reduzir movimento" no sistema vê o fundo parado (ver elev-tema.css).
 */

/** Número pseudoaleatório fixo por índice: as partículas ficam iguais a cada render. */
const rnd = (k: number) => {
    const x = Math.sin(k * 99.13) * 43758.5453;
    return x - Math.floor(x);
};

const PARTICULAS = Array.from({ length: 30 }, (_, k) => {
    const tamanho = 1 + Math.round(rnd(k + 41) * 3);
    const brilho = 4 + Math.round(rnd(k + 7) * 8);
    return {
        left: `${Math.round(rnd(k + 1) * 100)}%`,
        width: tamanho,
        height: tamanho,
        boxShadow: `0 0 ${brilho}px rgba(250, 210, 106, 0.8)`,
        animationDuration: `${14 + Math.round(rnd(k + 13) * 18)}s`,
        animationDelay: `${-Math.round(rnd(k + 23) * 30)}s`,
    };
});

export const FundoVivo = () => (
    <div className="elev-fundo-vivo" aria-hidden="true">
        <div className="elev-orbe elev-orbe-a" />
        <div className="elev-orbe elev-orbe-b" />
        <div className="elev-orbe elev-orbe-c" />
        <div className="elev-reflexo" />
        {PARTICULAS.map((estilo, i) => (
            <span key={i} className="elev-po" style={estilo} />
        ))}
    </div>
);
