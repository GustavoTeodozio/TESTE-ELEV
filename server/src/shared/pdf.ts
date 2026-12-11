/**
 * PDF simples de texto (A4, Helvetica), sem biblioteca: o mesmo gerador do frontend (src/pdf.ts),
 * aqui para o contrato sair igual para o investidor e para o administrador.
 * Acentos via WinAnsiEncoding (Latin-1). Quebra linhas longas e páginas automaticamente.
 */
export type LinhaPdf = { texto: string; tamanho?: number; negrito?: boolean; espaco?: number };

const LARGURA = 595;
const ALTURA = 842;
const MARGEM = 56;

const escapar = (s: string) =>
    s
        .replace(/[“”]/g, '"')
        .replace(/[‘’]/g, "'")
        .replace(/[–—]/g, "-")
        .replace(/[^\x20-\xff]/g, "?")
        .replace(/\\/g, "\\\\")
        .replace(/\(/g, "\\(")
        .replace(/\)/g, "\\)");

/** Quebra o texto em linhas que cabem na largura útil (aproximação: Helvetica ≈ 0,5 × tamanho por caractere). */
const quebrar = (texto: string, tamanho: number) => {
    const max = Math.floor((LARGURA - 2 * MARGEM) / (tamanho * 0.5));
    const linhas: string[] = [];
    let atual = "";
    for (const palavra of texto.split(/\s+/)) {
        if (atual && (atual + " " + palavra).length > max) {
            linhas.push(atual);
            atual = palavra;
        } else atual = atual ? `${atual} ${palavra}` : palavra;
    }
    linhas.push(atual);
    return linhas;
};

export const gerarPdf = (entrada: LinhaPdf[]): Buffer => {
    const linhas = entrada.flatMap((l) => quebrar(l.texto, l.tamanho ?? 10).map((texto, i) => ({ ...l, texto, espaco: i === 0 ? l.espaco : 0 })));
    const paginas: string[] = [];
    let atual: string[] = [];
    let y = ALTURA - MARGEM;
    for (const l of linhas) {
        const t = l.tamanho ?? 10;
        const passo = t * 1.45 + (l.espaco ?? 0);
        if (y - passo < MARGEM) {
            paginas.push(atual.join("\n"));
            atual = [];
            y = ALTURA - MARGEM;
        }
        y -= passo;
        atual.push(`BT /${l.negrito ? "F2" : "F1"} ${t} Tf ${MARGEM} ${y.toFixed(1)} Td (${escapar(l.texto)}) Tj ET`);
    }
    paginas.push(atual.join("\n"));

    const objs: string[] = [];
    const idsPaginas = paginas.map((_, i) => 5 + i * 2);
    objs[1] = "<< /Type /Catalog /Pages 2 0 R >>";
    objs[2] = `<< /Type /Pages /Kids [${idsPaginas.map((id) => `${id} 0 R`).join(" ")}] /Count ${paginas.length} >>`;
    objs[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
    objs[4] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>";
    paginas.forEach((conteudo, i) => {
        const id = idsPaginas[i]!;
        objs[id] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${LARGURA} ${ALTURA}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${id + 1} 0 R >>`;
        objs[id + 1] = `<< /Length ${Buffer.byteLength(conteudo, "latin1")} >>\nstream\n${conteudo}\nendstream`;
    });

    let saida = "%PDF-1.4\n";
    const offsets: number[] = [];
    for (let id = 1; id < objs.length; id++) {
        offsets[id] = Buffer.byteLength(saida, "latin1");
        saida += `${id} 0 obj\n${objs[id]}\nendobj\n`;
    }
    const xref = Buffer.byteLength(saida, "latin1");
    saida += `xref\n0 ${objs.length}\n0000000000 65535 f \n`;
    for (let id = 1; id < objs.length; id++) saida += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
    saida += `trailer\n<< /Size ${objs.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
    return Buffer.from(saida, "latin1");
};
