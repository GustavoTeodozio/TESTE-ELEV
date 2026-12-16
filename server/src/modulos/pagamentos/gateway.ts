/**
 * Contrato entre a ELEV e a empresa de pagamento (InfinitePay hoje).
 * O resto do sistema só conhece este arquivo: trocar de empresa é escrever outro arquivo que cumpra o contrato
 * (como infinitepay.ts) e registrá-lo em montar.ts. Tudo o que é próprio da empresa fica no arquivo dela:
 * chamadas à API, nomes dos campos do aviso, parâmetros do endereço de volta e quais comprovantes valem.
 */

export type MetodoPagamento = "pix" | "credit_card";

/** O que a ELEV pede para abrir a cobrança de um aporte. */
export type PedidoLink = {
    pedidoId: string; // o id do aporte
    descricao: string;
    valorCentavos: number;
    /**
     * Dados de quem paga, para vir preenchido (e travado) no checkout. Hoje a ELEV não manda (decisão de 16/12):
     * quem paga digita no checkout, e pode ser outra pessoa (um parente, por exemplo).
     */
    cliente?: { nome: string; email: string; telefone: string | null };
    retornoUrl: string; // para onde a pessoa volta depois de pagar
    webhookUrl: string; // onde a empresa avisa do pagamento
    validoAte: string; // ISO
};

/** Link criado. `referencia`: o identificador do link na empresa (guardado na coluna `slug`). */
export type LinkCriado = { url: string; referencia: string };

/**
 * Aviso de pagamento já traduzido para a ELEV, venha do webhook ou da volta do checkout.
 * Não vale nada sozinho: é sempre conferido com `conferir` antes de ativar o aporte.
 */
export type AvisoPagamento = {
    pedidoId: string; // o id do aporte
    transacaoId: string; // o id da transação na empresa (coluna `transacao_nsu`)
    referencia: string; // o mesmo de LinkCriado.referencia
    comprovanteUrl: string | null; // só se for um endereço da própria empresa
};

/** Resposta da empresa à conferência. */
export type Conferencia = {
    pago: boolean;
    valorCentavos: number | null; // o valor cobrado (o do aporte)
    valorPagoCentavos: number | null; // o que a pessoa pagou: maior quando o cartão foi parcelado com juros
    metodo: MetodoPagamento | null;
};

export interface GatewayPagamento {
    /** Nome curto da empresa ("infinitepay"): vai no banco, na auditoria e no endereço do webhook. */
    readonly provedor: string;
    criarLink(p: PedidoLink): Promise<LinkCriado>;
    /** Lê o corpo do webhook. null: não é um aviso de pagamento que dê para conferir. */
    lerWebhook(corpo: unknown): AvisoPagamento | null;
    /** Lê os parâmetros que o checkout pôs no endereço de volta. null: não veio nada para conferir. */
    lerRetorno(pedidoId: string, parametros: Record<string, string>): AvisoPagamento | null;
    /** Pergunta à empresa se o pagamento do aviso é verdadeiro. */
    conferir(aviso: AvisoPagamento): Promise<Conferencia>;
}
