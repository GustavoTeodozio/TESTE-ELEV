import type { Perfil } from "./api/tipos";

export type PageId =
    | "overview"
    | "investimentos"
    | "rentabilidade"
    | "assistente"
    | "carta"
    | "cartas"
    | "equipe"
    | "simulador"
    | "extratos"
    | "saque"
    | "cadastros"
    | "comissoes"
    | "saques"
    | "configuracoes"
    | "lotes";

type ItemMenu = {
    id: PageId;
    caminho: string;
    icon: string;
    label: string;
    curto: string;
    perfis: Perfil[];
    /** abre, mas mostra a tela "Em breve" */
    emBreve?: boolean;
    /** tem rota, mas não aparece no menu (ex.: "Saque agora", aberto pelos botões da página) */
    foraDoMenu?: boolean;
};

/** Telas do investidor (perfil único: toda conta que não é admin). O admin também abre, para ver o que o investidor vê. */
const AREA_INVESTIDOR: Perfil[] = ["admin", "usuario"];

/** Catálogo único do menu: lateral, barra de abas e folha "Mais" saem daqui, filtrados pelo perfil. */
export const MENU: ItemMenu[] = [
    // administração (só admin) vem primeiro
    { id: "cadastros", caminho: "/admin/cadastros", icon: "pi pi-id-card", label: "Cadastros", curto: "Cadastros", perfis: ["admin"] },
    { id: "equipe", caminho: "/equipe", icon: "pi pi-sitemap", label: "Rede completa", curto: "Rede", perfis: ["admin"] },
    { id: "comissoes", caminho: "/admin/comissoes", icon: "pi pi-percentage", label: "Comissões", curto: "Comissões", perfis: ["admin"] },
    { id: "saques", caminho: "/admin/saques", icon: "pi pi-download", label: "Saques", curto: "Saques", perfis: ["admin"] },
    { id: "cartas", caminho: "/admin/cartas-fianca", icon: "pi pi-file-check", label: "Carta fiança", curto: "Cartas", perfis: ["admin"] },
    { id: "lotes", caminho: "/admin/lotes", icon: "pi pi-box", label: "Lotes da carteira", curto: "Lotes", perfis: ["admin"] },
    // área do investidor
    { id: "overview", caminho: "/", icon: "pi pi-home", label: "Visão geral", curto: "Visão geral", perfis: AREA_INVESTIDOR },
    { id: "investimentos", caminho: "/investimentos", icon: "pi pi-wallet", label: "Meus investimentos", curto: "Investimentos", perfis: AREA_INVESTIDOR },
    { id: "rentabilidade", caminho: "/rentabilidade", icon: "pi pi-chart-line", label: "Rentabilidade", curto: "Rentabilidade", perfis: AREA_INVESTIDOR },
    { id: "equipe", caminho: "/equipe", icon: "pi pi-users", label: "Meus licenciados", curto: "Licenciados", perfis: ["usuario"] },
    { id: "simulador", caminho: "/simulador", icon: "pi pi-calculator", label: "Simulador", curto: "Simulador", perfis: AREA_INVESTIDOR },
    { id: "extratos", caminho: "/extratos", icon: "pi pi-list", label: "Extratos", curto: "Extratos", perfis: AREA_INVESTIDOR },
    { id: "carta", caminho: "/carta-fianca", icon: "pi pi-file-check", label: "Carta fiança", curto: "Carta fiança", perfis: ["usuario"] },
    { id: "saque", caminho: "/saque", icon: "pi pi-arrow-down", label: "Saque agora", curto: "Saque", perfis: AREA_INVESTIDOR, foraDoMenu: true },
    // aberto pelo botão "Configurações" do rodapé do menu e pelo sino
    { id: "configuracoes", caminho: "/configuracoes", icon: "pi pi-cog", label: "Configurações", curto: "Configurações", perfis: AREA_INVESTIDOR, foraDoMenu: true },
    // bloqueados com selo "em breve", no fim da lista (depois de Premiações, que nem abre)
    { id: "assistente", caminho: "/assistente", icon: "pi pi-sparkles", label: "Assistente IA", curto: "Assistente", perfis: AREA_INVESTIDOR, emBreve: true },
];

export type GrupoMenu = { id: "admin" | "investidor"; titulo: string | null; icone: string; itens: ItemMenu[] };

/**
 * Menu em blocos. Para o admin: "Administração" (telas só dele) e "Área do investidor" (o que o investidor vê).
 * O investidor tem um bloco só, sem título.
 */
export const gruposDoMenu = (perfil: Perfil): GrupoMenu[] => {
    const itens = menuDoPerfil(perfil);
    if (perfil !== "admin") return [{ id: "investidor", titulo: null, icone: "pi pi-user", itens }];
    const soAdmin = (m: ItemMenu) => m.perfis.length === 1 && m.perfis[0] === "admin";
    return [
        { id: "admin", titulo: "Administração", icone: "pi pi-shield", itens: itens.filter(soAdmin) },
        { id: "investidor", titulo: "Área do investidor", icone: "pi pi-user", itens: itens.filter((m) => !soAdmin(m)) },
    ];
};

/** Páginas que o perfil pode abrir (inclui as que não ficam no menu). */
const paginasDoPerfil = (perfil: Perfil) => MENU.filter((m) => m.perfis.includes(perfil));

/** Itens do menu do perfil. */
export const menuDoPerfil = (perfil: Perfil) => paginasDoPerfil(perfil).filter((m) => !m.foraDoMenu);

/** Página do caminho (independe do perfil) — o bloqueio é decidido depois. */
export const paginaDoCaminho = (caminho: string): PageId | null => MENU.find((m) => m.caminho === caminho)?.id ?? null;

export const podeVer = (perfil: Perfil, pagina: PageId) => paginasDoPerfil(perfil).some((m) => m.id === pagina);

export const caminhoDe = (pagina: PageId) => MENU.find((m) => m.id === pagina)!.caminho;

export const inicioDoPerfil = (perfil: Perfil) => (perfil === "admin" ? "/admin/cadastros" : "/");
