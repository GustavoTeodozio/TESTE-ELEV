/**
 * PDF simples de texto (A4, Helvetica), gerado no navegador, sem biblioteca.
 * Acentos do português via WinAnsiEncoding (Latin-1). Quebra em páginas automaticamente.
 */
export type LinhaPdf = { texto: string; tamanho?: number; negrito?: boolean; espaco?: number };

const LARGURA = 595;
const ALTURA = 842;
const MARGEM = 50;

const escapar = (s: string) =>
    s
        .replace(/[“”]/g, '"')
        .replace(/[‘’]/g, "'")
        .replace(/[–—]/g, "-")
        .replace(/[^\x20-\xff]/g, "?")
        .replace(/\\/g, "\\\\")
        .replace(/\(/g, "\\(")
        .replace(/\)/g, "\\)");

export const gerarPdf = (linhas: LinhaPdf[]): Blob => {
    // monta as páginas: cada linha desce `tamanho * 1.45` pontos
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

    // objetos: 1 catálogo, 2 páginas, 3 e 4 fontes, depois (página, conteúdo) para cada página
    const objs: string[] = [];
    const idsPaginas = paginas.map((_, i) => 5 + i * 2);
    objs[1] = "<< /Type /Catalog /Pages 2 0 R >>";
    objs[2] = `<< /Type /Pages /Kids [${idsPaginas.map((id) => `${id} 0 R`).join(" ")}] /Count ${paginas.length} >>`;
    objs[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
    objs[4] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>";
    paginas.forEach((conteudo, i) => {
        const id = idsPaginas[i]!;
        objs[id] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${LARGURA} ${ALTURA}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${id + 1} 0 R >>`;
        objs[id + 1] = `<< /Length ${conteudo.length} >>\nstream\n${conteudo}\nendstream`;
    });

    let saida = "%PDF-1.4\n";
    const offsets: number[] = [];
    for (let id = 1; id < objs.length; id++) {
        offsets[id] = saida.length;
        saida += `${id} 0 obj\n${objs[id]}\nendobj\n`;
    }
    const xref = saida.length;
    saida += `xref\n0 ${objs.length}\n0000000000 65535 f \n`;
    for (let id = 1; id < objs.length; id++) saida += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
    saida += `trailer\n<< /Size ${objs.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;

    // cada caractere já está em Latin-1 (escapar trocou o resto): 1 byte por caractere
    const bytes = new Uint8Array(saida.length);
    for (let i = 0; i < saida.length; i++) bytes[i] = saida.charCodeAt(i) & 0xff;
    return new Blob([bytes], { type: "application/pdf" });
};

export const baixarArquivo = (nome: string, blob: Blob) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = nome;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
};
