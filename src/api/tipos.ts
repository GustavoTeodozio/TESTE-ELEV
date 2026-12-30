/** "usuario": toda conta que não é admin (perfil único: investe e indica); na tela aparece como "Investidor". */
export type Perfil = "admin" | "usuario";
/** `trocarSenha`: entrou com a senha provisória do e-mail e precisa criar a própria antes de usar o painel. */
export type Usuario = { id: string; nome: string; email: string; perfil: Perfil; trocarSenha?: boolean };

/**
 * `perfil` "usuario" = conta comum (investe e pode ter indicados); "admin" só na rede completa, como raiz de quem entrou pelo link geral.
 * `em_analise` = cadastro enviado pelo link, ainda não aprovado pelo admin.
 */
export type NoRede = {
    id: string;
    nome: string;
    perfil: "usuario" | "admin";
    nivel: number;
    status: "ativo" | "inativo" | "em_analise";
    indicacoesDiretas: number;
    filhos: NoRede[];
};
export type Rede = {
    escopo: "propria" | "completa";
    estatisticas: { indicacoesDiretas: number; totalContas: number; emAnalise: number; profundidade: number };
    arvore: NoRede[];
};
/** GET /api/conta/sonho: o sonho, quanto ele custa (null: ainda não respondeu) e quanto a pessoa já aportou. */
export type Sonho = "carro" | "moto" | "imovel" | "patrimonio";
export type MeuSonho = { sonho: Sonho | null; valorCentavos: number | null; aportadoCentavos: number; pct: number };
/** O link de indicação da conta: quem abre se cadastra já ligado a ela. */
export type LinksConvite = { link: string; validadeLink: string };

export type Posicao = "captador" | "ascendente_1" | "ascendente_2";
export type Comissao = {
    beneficiarioId: string;
    beneficiarioNome: string;
    posicao: Posicao;
    taxaUnicaBps: number;
    /** Taxa mensal efetiva sobre o principal (no modelo B: 60, 45 ou 30 bps). */
    taxaMensalBps: number;
    /** Modelo B: fatia do rendimento mensal do investidor (2000 = 20%). null nos aportes antigos (Modelo A). */
    percentualRendimentoBps: number | null;
    meses: number;
    parcelaInicialCentavos: number;
    parcelaMensalCentavos: number;
    parcelasMensaisCentavos: number[];
    totalCentavos: number;
};
export type Aporte = {
    id: string;
    investidorId?: string;
    investidorNome: string;
    /** null: investidor direto da ELEV, sem indicador (aporte sem comissão). */
    captadorNome: string | null;
    principalCentavos: number;
    dataAporte: string;
    vencimento: string;
    prazoMeses: number;
    taxaInvestidorMesBps: number;
    rendimentoMensalCentavos: number;
    rendimentoTotalCentavos: number;
    principalRestituidoCentavos: number;
    totalNoVencimentoCentavos: number;
    comissoes?: Comissao[];
    totalRedeCentavos?: number;
    /** "aguardando_pagamento": registrado pelo investidor, ainda não rende (exemplos sem status contam como ativos) */
    status?: "aguardando_pagamento" | "ativo" | "nao_pago";
    pagamentoConfirmadoEm?: string | null;
    contratoAssinadoEm?: string | null;
    /** Pago online: método, valor pago (maior que o aporte se o cartão foi parcelado com juros) e o comprovante. */
    pagamento?: PagamentoAporte | null;
};
export type PagamentoAporte = { metodo: "pix" | "credit_card" | null; valorPagoCentavos: number | null; comprovanteUrl: string | null; pagoEm: string | null };
export type Notificacao = { id: string; tipo: string; titulo: string; texto: string; link: string | null; criadoEm: string; lida: boolean };
export type ComissaoConsultor = Comissao & { aporteId: string; dataAporte: string; vencimento: string; principalCentavos: number; captadorNome: string };

export type Solicitacao = {
    id: string;
    status: "pendente" | "aprovada" | "recusada";
    perfilSolicitado: "usuario";
    nome: string;
    cpf: string;
    email: string;
    dataNascimento: string;
    logradouro: string;
    numero: string;
    complemento: string | null;
    bairro: string;
    cidade: string;
    uf: string;
    cep: string;
    documentoId: string;
    /** null quando veio pelo link geral da ELEV e ainda não foi escolhido um indicador. */
    indicadorId: string | null;
    indicadorNome: string | null;
    /** link geral: quem a pessoa disse que passou o link (texto livre). */
    quemIndicou?: string | null;
    origem: "convite" | "link_geral";
    usuarioId: string | null;
    motivoRecusa: string | null;
    criadoEm: string;
    consentimentoVersao: string | null;
    consentimentoEm: string | null;
};
/** Formulário de convite barrado: o CPF ou o e-mail já tinham conta ou cadastro em análise. */
export type CadastroBarrado = {
    id: string;
    nome: string;
    cpf: string;
    email: string;
    motivo: "conta_existente" | "cadastro_em_analise" | "cpf_e_email_de_contas_diferentes";
    indicadorId: string | null;
    indicadorNome: string | null;
    origem: "convite" | "link_geral";
    criadoEm: string;
};
export type Conta = {
    id: string;
    nome: string;
    email: string;
    cpf: string | null;
    perfil: Perfil;
    status: "ativo" | "inativo";
    origem: string;
    indicadorId: string | null;
    indicadorNome: string | null;
    documentoId: string | null;
    criadoEm: string;
    /** 1 = o admin liberou a comissão desta conta (só então ela entra no saque) */
    comissaoLiberada: number;
};

export const NOME_PERFIL: Record<Perfil, string> = { admin: "Administrador", usuario: "Investidor" };
/** "20%", "5%", "0,6%": percentual curto, sem casas decimais sobrando. */
export const pctCurto = (bps: number) => `${(bps / 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;

/** Como a taxa aparece na tela: "5% + 20% do rendimento" (modelo B) ou "5,00% + 0,50% a.m." (Modelo A, aportes antigos). */
export const descreverTaxa = (c: Pick<Comissao, "taxaUnicaBps" | "taxaMensalBps" | "percentualRendimentoBps">) => {
    const unica = c.taxaUnicaBps ? `${pctCurto(c.taxaUnicaBps)} + ` : "";
    return c.percentualRendimentoBps != null ? `${unica}${pctCurto(c.percentualRendimentoBps)} do rendimento` : `${unica}${pctCurto(c.taxaMensalBps)} a.m.`;
};

export const NOME_POSICAO: Record<Posicao, string> = { captador: "Executivo", ascendente_1: "1º ascendente", ascendente_2: "2º ascendente" };

/** Tipos de chave Pix aceitos para receber os saques. */
export type TipoChavePix = "cpf" | "cnpj" | "email" | "celular" | "aleatoria";
export const NOME_TIPO_CHAVE: Record<TipoChavePix, string> = { cpf: "CPF", cnpj: "CNPJ", email: "e-mail", celular: "celular", aleatoria: "chave aleatória" };
/** A chave Pix cadastrada pela pessoa, com o meio escondido. */
export type ChavePix = { tipo: TipoChavePix; mascara: string };

export type StatusSaque = "pendente" | "aprovado" | "pago" | "recusado";
export type TipoSaque = "rendimento" | "vencimento" | "comissao";
export type PedidoSaque = {
    id: string;
    tipo: TipoSaque;
    valorCentavos: number;
    /** taxa do saque (R$ 5,00), descontada do valor */
    taxaCentavos: number;
    /** o que cai no Pix: valor menos a taxa */
    recebeCentavos: number;
    chavePixTipo: TipoChavePix;
    /** mascarada para o investidor; completa na fila do admin */
    chavePix: string;
    status: StatusSaque;
    motivoRecusa: string | null;
    criadoEm: string;
    pagoEm: string | null;
};
/** GET /api/saques: o que a tela "Saque agora" precisa. */
export type MeuSaque = {
    rendimentosCentavos: number;
    capitalLiberadoCentavos: number;
    sacadoCentavos: number;
    disponivelCentavos: number;
    prazoHoras: number;
    taxaCentavos: number;
    /** saque mínimo por pedido (R$ 30) */
    minimoCentavos?: number;
    /** já existe um pedido pendente ou aprovado: só um aberto por vez */
    temPedidoAberto?: boolean;
    /** a chave Pix cadastrada; null pede o cadastro antes do primeiro saque */
    chavePix: ChavePix | null;
    pedidos: PedidoSaque[];
    /** comissões já creditadas e liberadas pelo admin (entram no disponível, junto com rendimentos e capital vencido) */
    comissoesCentavos?: number;
};
export type SaqueNaFila = PedidoSaque & { usuarioId: string; usuarioNome: string; analisadoEm: string | null };
export type FilaSaques = {
    itens: SaqueNaFila[];
    resumo: {
        pendentes: number;
        pendentesCentavos: number;
        pagosMes: number;
        pagosMesCentavos: number;
        vencimentos30Dias: number;
        vencimentos30DiasCentavos: number;
        comissoesMesCentavos: number;
    };
};
export const NOME_STATUS_SAQUE: Record<StatusSaque, string> = { pendente: "Em análise", aprovado: "Aprovado", pago: "Pago", recusado: "Recusado" };
export const CLASSE_STATUS_SAQUE: Record<StatusSaque, string> = { pendente: "is-ouro", aprovado: "is-azul", pago: "is-ativo", recusado: "is-erro" };
export const NOME_TIPO_SAQUE: Record<TipoSaque, string> = { rendimento: "Rendimento", vencimento: "Vencimento", comissao: "Comissão" };
export const destinoPix = (tipo: TipoChavePix) => `Pix — ${NOME_TIPO_CHAVE[tipo] ?? tipo}`;

// ---------- Configurações da conta ----------
export type Notificacoes = {
    creditoRendimento: boolean;
    saquePago: boolean;
    vencimentoContrato: boolean;
    novoIndicado: boolean;
    novidades: boolean;
    porEmail: boolean;
    porWhatsapp: boolean;
};
export type PerfilConta = {
    nome: string;
    perfil: Perfil;
    /** mascarado: 123.***.***-45 (nulo para o administrador inicial) */
    cpf: string | null;
    dataNascimento: string | null;
    email: string;
    celular: string | null;
    cep: string | null;
    logradouro: string | null;
    numero: string | null;
    complemento: string | null;
    bairro: string | null;
    cidade: string | null;
    uf: string | null;
};
export type PixConta = ChavePix | null;
/** GET /api/conta */
export type MinhaConta = {
    perfil: PerfilConta;
    pix: PixConta;
    notificacoes: Notificacoes;
    aparelhos: { id: string; aparelho: string; entrouEm: string; ultimoUsoEm: string; atual: boolean }[];
    pedidosPendentes: { id: string; tipo: "encerramento" | "revogacao"; criadoEm: string }[];
};

/** Carta fiança (uma por aporte confirmado). */
export type StatusCarta = "pendente" | "disponivel" | "recusada";
export type CartaFianca = { id: string; aporteId: string; status: StatusCarta; solicitadaEm: string; liberadaEm: string | null; motivoRecusa: string | null };
export type MinhasCartas = { prazoDias: number; itens: { aporteId: string; valorCentavos: number; dataAporte: string; vencimento: string; carta: CartaFianca | null }[] };
export type CartaNaFila = CartaFianca & { usuarioId: string; usuarioNome: string; usuarioEmail: string; valorCentavos: number; dataAporte: string; analisadaEm: string | null };
export type FilaCartas = { prazoDias: number; pendentes: number; itens: CartaNaFila[] };
export const NOME_STATUS_CARTA: Record<StatusCarta, string> = { pendente: "Solicitada", disponivel: "Disponível", recusada: "Recusada" };
export const CLASSE_STATUS_CARTA: Record<StatusCarta, string> = { pendente: "is-ouro", disponivel: "is-ativo", recusada: "is-erro" };

/** Conferência dos documentos com foto (o arquivo pode ter se perdido no servidor). */
export type MotivoDocumentoFaltando = "ausente" | "ilegivel" | "sem_documento";
export type ContaSemDocumento = { id: string; nome: string; email: string; motivo: MotivoDocumentoFaltando; pedidoEm: string | null };
export type ConferenciaDocumentos = { conferidas: number; faltando: ContaSemDocumento[]; emailLigado: boolean };
export const NOME_MOTIVO_DOCUMENTO: Record<MotivoDocumentoFaltando, string> = {
    ausente: "Arquivo não está mais no servidor",
    ilegivel: "Arquivo não abre",
    sem_documento: "Conta sem documento",
};
