import type { Config } from "../../config";
import type { GatewayPagamento } from "./gateway";
import { criarInfinitePay } from "./infinitepay";

/**
 * Escolhe a empresa de pagamento pela variável PAGAMENTO_PROVEDOR.
 * Sem a chave da empresa escolhida, o pagamento online fica desligado (null) e só o admin confirma os aportes.
 * Para outra empresa: criar o arquivo dela (cumprindo gateway.ts), pôr o nome em PAGAMENTO_PROVEDOR (config.ts) e um caso aqui.
 */
export const montarPagamentos = (config: Config): GatewayPagamento | null => {
    switch (config.PAGAMENTO_PROVEDOR) {
        case "infinitepay":
            return config.INFINITEPAY_CHAVE ? criarInfinitePay({ handle: config.INFINITEPAY_HANDLE, chave: config.INFINITEPAY_CHAVE }) : null;
    }
};

/** Linha do log de arranque. */
export const descreverPagamentos = (config: Config, g: GatewayPagamento | null) =>
    g ? `Pagamento online: ${g.provedor}` : `Pagamento online desligado (${config.PAGAMENTO_PROVEDOR} sem chave): só o admin confirma os aportes.`;
