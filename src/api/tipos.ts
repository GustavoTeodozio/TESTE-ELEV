export type Perfil = "admin" | "consultor" | "usuario";
export type Usuario = { id: string; nome: string; email: string; perfil: Perfil };

export type NoRede = { id: string; nome: string; nivel: number; status: "ativo" | "inativo"; indicacoesDiretas: number; filhos: NoRede[] };
export type Rede = {
    escopo: "propria" | "completa";
    estatisticas: { indicacoesDiretas: number; totalConsultores: number; profundidade: number };
    arvore: NoRede[];
};
export type LinksConvite = { convidarConsultor: string; indicarInvestidor: string; validade: { consultor: string; investidor: string } };

export type Posicao = "captador" | "ascendente_1" | "ascendente_2";
export type Comissao = {
    beneficiarioId: string;
    beneficiarioNome: string;
    posicao: Posicao;
    taxaUnicaBps: number;
    taxaMensalBps: number;
    meses: number;
    parcelaInicialCentavos: number;
    parcelaMensalCentavos: number;
    parcelasMensaisCentavos: number[];
    totalCentavos: number;
};
export type Aporte = {
    id: string;
    investidorNome: string;
    captadorNome: string;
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
};
export type ComissaoConsultor = Comissao & { aporteId: string; dataAporte: string; vencimento: string; principalCentavos: number; captadorNome: string };

export type Solicitacao = {
    id: string;
    status: "pendente" | "aprovada" | "recusada";
    perfilSolicitado: "consultor" | "usuario";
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
    origem: "convite" | "link_geral";
    usuarioId: string | null;
    motivoRecusa: string | null;
    criadoEm: string;
    consentimentoVersao: string | null;
    consentimentoEm: string | null;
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
};

export const NOME_PERFIL: Record<Perfil, string> = { admin: "Administrador", consultor: "Consultor", usuario: "Investidor" };
export const NOME_POSICAO: Record<Posicao, string> = { captador: "Captador direto", ascendente_1: "Ascendente imediato", ascendente_2: "2º ascendente" };
