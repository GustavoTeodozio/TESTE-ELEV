import { Socket } from "node:net";
import { ErroApp } from "../shared/erros";

export type ResultadoVerificacao = { limpo: true } | { limpo: false; ameaca: string };

/** Verificação de arquivos enviados (antivírus). */
export interface VerificadorArquivos {
    readonly ativo: boolean;
    verificar(conteudo: Buffer): Promise<ResultadoVerificacao>;
}

/** Sem antivírus configurado: deixa passar (a API avisa na inicialização). */
export const semAntivirus: VerificadorArquivos = { ativo: false, verificar: async () => ({ limpo: true }) };

/**
 * ClamAV via clamd (protocolo INSTREAM, porta 3310). Falha fechado: se o clamd não responder,
 * o envio é recusado em vez de gravar um arquivo não verificado.
 */
export class Clamd implements VerificadorArquivos {
    readonly ativo = true;
    constructor(
        private readonly host: string,
        private readonly porta: number,
        private readonly tempoMs = 15_000,
    ) {}

    verificar(conteudo: Buffer): Promise<ResultadoVerificacao> {
        return new Promise((resolver, rejeitar) => {
            const socket = new Socket();
            const partes: Buffer[] = [];
            const falhar = () => {
                socket.destroy();
                rejeitar(new ErroApp(503, "antivirus_indisponivel", "Não foi possível verificar o arquivo agora. Tente de novo em alguns minutos."));
            };
            socket.setTimeout(this.tempoMs, falhar);
            socket.once("error", falhar);
            socket.on("data", (d: Buffer) => partes.push(d));
            socket.once("end", () => {
                const resposta = Buffer.concat(partes).toString("utf8").replace(/\0/g, "").trim(); // "stream: OK" | "stream: Eicar-Test-Signature FOUND"
                if (/: OK$/.test(resposta)) return resolver({ limpo: true });
                const achado = resposta.match(/: (.+) FOUND$/);
                if (achado) return resolver({ limpo: false, ameaca: achado[1]! });
                falhar();
            });
            socket.connect(this.porta, this.host, () => {
                socket.write("zINSTREAM\0");
                for (let i = 0; i < conteudo.length; i += 64 * 1024) {
                    const bloco = conteudo.subarray(i, i + 64 * 1024);
                    const tamanho = Buffer.alloc(4);
                    tamanho.writeUInt32BE(bloco.length);
                    socket.write(Buffer.concat([tamanho, bloco]));
                }
                socket.write(Buffer.alloc(4)); // fim do stream
            });
        });
    }
}
