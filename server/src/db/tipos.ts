import type { Generated } from "kysely";
import type { TipoChavePix } from "../shared/pix";

/**
 * Tipos das tabelas, usados pelo Kysely para checar cada consulta.
 * Convenções (iguais no SQLite e no Postgres/Supabase):
 *  - ids são UUID em texto, gerados pela aplicação;
 *  - datas e horários são texto ISO 8601 (data: AAAA-MM-DD; instante: ISO com "Z");
 *  - dinheiro em centavos (inteiro) e taxas em pontos-base (1% = 100 bps).
 */

/** "usuario": toda conta que não é administrador (investe e indica; na tela, "Investidor"). "consultor" só existiu até a migração 0012. */
export type Perfil = "admin" | "usuario";
/** O que a pessoa quer conquistar (pergunta da Visão geral). */
export type Sonho = "carro" | "moto" | "imovel" | "patrimonio";
export type StatusConta = "ativo" | "inativo";
export type TipoConvite = "consultor" | "investidor";
export type StatusSolicitacao = "pendente" | "aprovada" | "recusada";
/** "nao_pago": o administrador marcou que o dinheiro não veio; some das listas e não rende nem gera comissão (dá para desfazer). */
export type StatusAporte = "aguardando_pagamento" | "ativo" | "nao_pago";
export type PosicaoComissao = "captador" | "ascendente_1" | "ascendente_2";

/** Dados pessoais exigidos no cadastro (repetidos em usuarios e solicitacoes_cadastro). */
export interface ColunasDadosPessoais {
    nome: string;
    cpf: string | null; // só dígitos; nulo apenas para o administrador inicial
    email: string; // sempre minúsculo
    data_nascimento: string | null;
    logradouro: string | null;
    numero: string | null;
    complemento: string | null;
    bairro: string | null;
    cidade: string | null;
    uf: string | null;
    cep: string | null; // só dígitos
}

/** Registro do consentimento LGPD (versão do aviso de privacidade aceito, quando e por quem). */
export interface ColunasConsentimento {
    consentimento_versao: string | null;
    consentimento_em: string | null;
    consentimento_origem: "titular" | "declarado_admin" | null;
}

export interface TabelaUsuarios extends ColunasDadosPessoais, ColunasConsentimento {
    id: string;
    perfil: Perfil;
    status: StatusConta;
    /** Quem indicou: o "pai" na rede e o executivo (captador) dos aportes desta conta. */
    indicador_id: string | null;
    senha_hash: string | null;
    documento_id: string | null;
    /** o admin pediu para a pessoa anexar o documento de novo (null: nada pedido) */
    documento_pedido_em: string | null;
    /** o sonho escolhido na Visão geral (migração 0021); null = ainda não respondeu */
    sonho: Sonho | null;
    /** quanto custa o sonho (migração 0022); null = ainda não informou */
    sonho_valor_centavos: number | null;
    origem: "manual" | "convite" | "inicial";
    criado_em: string;
    atualizado_em: string;
    /** WhatsApp, só dígitos (DDD + número) */
    celular: string | null;
    /** chave Pix que o saque já traz marcada; nula = CPF (ou e-mail, para quem não tem CPF) */
    chave_pix_preferida: "cpf" | "email" | null;
    /** Chave Pix cadastrada pela pessoa para receber os saques (migração 0018); null = ainda não cadastrou. */
    chave_pix_tipo: TipoChavePix | null;
    chave_pix: string | null;
    /** 1 = o administrador liberou a comissão: só então as comissões entram no saldo de saque. */
    comissao_liberada: Generated<number>;
    /** 1 = entrou com a senha provisória do e-mail e ainda precisa criar a própria senha. */
    trocar_senha: Generated<number>;
}

export interface TabelaSessoes {
    id: string;
    usuario_id: string;
    token_hash: string;
    expira_em: string;
    criado_em: string;
    /** "Chrome · Windows", lido do User-Agent no login */
    aparelho: string | null;
    ultimo_uso_em: string | null;
}

export interface TabelaPreferenciasNotificacao {
    usuario_id: string;
    credito_rendimento: number; // 0 | 1
    saque_pago: number;
    vencimento_contrato: number;
    novo_indicado: number;
    novidades: number;
    por_email: number;
    por_whatsapp: number;
    atualizado_em: string;
}

export type TipoLote = "AU" | "AUTO" | "MOBI" | "IMB";
export interface TabelaLotes {
    id: string;
    tipo: TipoLote;
    /** mês do ciclo: AAAA-MM */
    ciclo: string;
    codigo: string;
    descricao: string | null;
    percentual_bps: number;
    status: "aberto" | "fechado";
    criado_por: string | null;
    criado_em: string;
    atualizado_em: string;
}

export type TipoPedidoTitular = "encerramento" | "revogacao";
export interface TabelaPedidosTitular {
    id: string;
    usuario_id: string;
    tipo: TipoPedidoTitular;
    status: "pendente" | "concluido" | "cancelado";
    criado_em: string;
    concluido_em: string | null;
}

export interface TabelaTokensSenha {
    id: string;
    usuario_id: string;
    token_hash: string;
    expira_em: string;
    usado_em: string | null;
    criado_em: string;
}

export interface TabelaDocumentos {
    id: string;
    chave_armazenamento: string;
    nome_original: string;
    tipo_mime: string;
    tamanho_bytes: number;
    sha256: string;
    enviado_em: string;
}

export interface TabelaConvites {
    id: string;
    codigo: string;
    consultor_id: string;
    tipo: TipoConvite;
    ativo: number; // 1/0 (booleano portátil)
    criado_em: string;
    expira_em: string | null;
    renovado_em: string | null;
}

export interface TabelaConvitesGerais {
    id: string;
    /** Um link geral por público. */
    tipo: TipoConvite;
    codigo: string;
    ativo: number;
    criado_em: string;
    expira_em: string;
    renovado_em: string | null;
    criado_por: string | null;
}

export interface TabelaLimites {
    chave: string;
    contagem: number;
    janela_fim: string;
}

export interface TabelaSolicitacoes extends ColunasDadosPessoais, ColunasConsentimento {
    consentimento_ip: string | null;
    consentimento_user_agent: string | null;
    id: string;
    cpf: string; // na solicitação o CPF é sempre obrigatório
    convite_id: string | null; // convite de consultor…
    convite_geral_id: string | null; // …ou link geral da ELEV (exatamente um dos dois)
    indicador_id: string | null; // nulo no link geral até o admin escolher na aprovação
    /** link geral: quem a pessoa disse que passou o link (texto livre, só para orientar o admin) */
    quem_indicou: string | null;
    /** o sonho e o valor informados no cadastro (migração 0023), copiados para a conta na aprovação; null = não respondeu */
    sonho: Sonho | null;
    sonho_valor_centavos: number | null;
    /** sempre "usuario" desde o perfil único (a coluna fica para os cadastros antigos) */
    perfil_solicitado: "usuario";
    documento_id: string;
    status: StatusSolicitacao;
    motivo_recusa: string | null;
    usuario_id: string | null;
    analisado_por: string | null;
    analisado_em: string | null;
    criado_em: string;
}

export interface TabelaAuditoria {
    id: string;
    ator_id: string | null;
    acao: string;
    alvo_tipo: string;
    alvo_id: string;
    detalhes: string | null; // JSON
    criado_em: string;
}

export interface TabelaAportes {
    id: string;
    investidor_id: string;
    captador_id: string | null; // null: investidor direto da ELEV, sem comissões
    plano: string;
    principal_centavos: number;
    data_aporte: string;
    vencimento: string;
    prazo_meses: number;
    taxa_investidor_mes_bps: number;
    rendimento_total_centavos: number;
    criado_por: string;
    criado_em: string;
    /** "aguardando_pagamento" não rende nem gera comissão até o administrador confirmar */
    status: StatusAporte;
    pagamento_confirmado_em: string | null;
    pagamento_confirmado_por: string | null;
    /** PDF do contrato assinado (tabela documentos), anexado pelo administrador */
    contrato_assinado_id: string | null;
    contrato_assinado_em: string | null;
}

/** Link de pagamento de um aporte. "pago" só depois de conferido na própria empresa de pagamento. */
export interface TabelaPagamentos {
    id: string;
    aporte_id: string;
    provedor: string; // a empresa ("infinitepay"), como em GatewayPagamento.provedor
    slug: string; // a referência do link na empresa
    url: string;
    valor_centavos: number;
    valido_ate: string;
    status: "aberto" | "pago";
    transacao_nsu: string | null; // o id da transação na empresa
    metodo: "pix" | "credit_card" | null;
    valor_pago_centavos: number | null; // maior que o valor quando o cartão foi parcelado com juros
    comprovante_url: string | null;
    pago_em: string | null;
    criado_em: string;
}

/** Aviso do sino. */
export interface TabelaNotificacoes {
    id: string;
    usuario_id: string;
    tipo: string;
    titulo: string;
    texto: string;
    link: string | null;
    criado_em: string;
    lida_em: string | null;
}

export interface TabelaComissoes {
    id: string;
    aporte_id: string;
    beneficiario_id: string;
    beneficiario_nome: string; // retrato do nome no momento da simulação
    posicao: PosicaoComissao;
    taxa_unica_bps: number;
    taxa_mensal_bps: number;
    meses: number;
    parcela_inicial_centavos: number;
    parcela_mensal_centavos: number;
    total_centavos: number;
    percentual_rendimento_bps: number | null; // Modelo B: % do rendimento mensal; Modelo A: null
}

export type TipoSaque = "rendimento" | "vencimento" | "comissao";
export type StatusSaque = "pendente" | "aprovado" | "pago" | "recusado";

export interface TabelaSaques {
    id: string;
    usuario_id: string;
    tipo: TipoSaque;
    valor_centavos: number;
    chave_pix_tipo: TipoChavePix;
    chave_pix: string; // retrato da chave cadastrada no momento do pedido
    /** Taxa do saque, descontada do valor: a pessoa recebe valor_centavos - taxa_centavos (0 nos saques antigos). */
    taxa_centavos: number;
    status: StatusSaque;
    motivo_recusa: string | null;
    criado_em: string;
    analisado_por: string | null;
    analisado_em: string | null;
    pago_em: string | null;
}

/** Carta fiança de um aporte: pedida pelo investidor, liberada pelo admin com o PDF da seguradora. */
export type StatusCartaFianca = "pendente" | "disponivel" | "recusada";
export interface TabelaCartasFianca {
    id: string;
    aporte_id: string;
    usuario_id: string;
    status: StatusCartaFianca;
    solicitada_em: string;
    /** PDF emitido pela seguradora (tabela documentos), anexado pelo administrador */
    documento_id: string | null;
    motivo_recusa: string | null;
    analisada_por: string | null;
    analisada_em: string | null;
}

/** Formulário de convite barrado (CPF ou e-mail já com conta ou cadastro em análise). */
export type MotivoBarrado = "conta_existente" | "cadastro_em_analise" | "cpf_e_email_de_contas_diferentes";
export interface TabelaCadastrosBarrados {
    id: string;
    nome: string;
    cpf: string;
    email: string;
    motivo: MotivoBarrado;
    convite_id: string | null;
    convite_geral_id: string | null;
    indicador_id: string | null;
    criado_em: string;
}

export interface BancoDeDados {
    usuarios: TabelaUsuarios;
    sessoes: TabelaSessoes;
    tokens_senha: TabelaTokensSenha;
    documentos: TabelaDocumentos;
    convites: TabelaConvites;
    limites_tentativas: TabelaLimites;
    convites_gerais: TabelaConvitesGerais;
    solicitacoes_cadastro: TabelaSolicitacoes;
    auditoria: TabelaAuditoria;
    aportes_simulados: TabelaAportes;
    comissoes_simuladas: TabelaComissoes;
    saques: TabelaSaques;
    preferencias_notificacao: TabelaPreferenciasNotificacao;
    pedidos_titular: TabelaPedidosTitular;
    lotes: TabelaLotes;
    pagamentos: TabelaPagamentos;
    notificacoes: TabelaNotificacoes;
    cadastros_barrados: TabelaCadastrosBarrados;
    cartas_fianca: TabelaCartasFianca;
}
