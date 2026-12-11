import type { Perfil } from "./api/tipos";

export type PageId = "overview" | "investimentos" | "rentabilidade" | "assistente" | "equipe" | "simulador" | "extratos" | "cadastros" | "comissoes";

type ItemMenu = { id: PageId; caminho: string; icon: string; label: string; curto: string; perfis: Perfil[]; /** abre, mas mostra a tela "Em breve" */ emBreve?: boolean };

const PADRAO: Perfil[] = ["consultor", "usuario"];
/** Telas do investidor: o admin também abre, para ver o que investidores e consultores veem (dados de exemplo). */
const AREA_INVESTIDOR: Perfil[] = ["admin", ...PADRAO];

/** Catálogo único do menu: lateral, barra de abas e folha "Mais" saem daqui, filtrados pelo perfil. */
export const MENU: ItemMenu[] = [
    // administração (só admin) vem primeiro
    { id: "cadastros", caminho: "/admin/cadastros", icon: "pi pi-id-card", label: "Cadastros", curto: "Cadastros", perfis: ["admin"] },
    { id: "equipe", caminho: "/equipe", icon: "pi pi-sitemap", label: "Rede completa", curto: "Rede", perfis: ["admin"] },
    { id: "comissoes", caminho: "/admin/comissoes", icon: "pi pi-percentage", label: "Comissões", curto: "Comissões", perfis: ["admin"] },
    // área do investidor
    { id: "overview", caminho: "/", icon: "pi pi-home", label: "Visão geral", curto: "Visão geral", perfis: AREA_INVESTIDOR },
    { id: "investimentos", caminho: "/investimentos", icon: "pi pi-wallet", label: "Meus investimentos", curto: "Investimentos", perfis: AREA_INVESTIDOR },
    { id: "rentabilidade", caminho: "/rentabilidade", icon: "pi pi-chart-line", label: "Rentabilidade", curto: "Rentabilidade", perfis: AREA_INVESTIDOR },
    { id: "equipe", caminho: "/equipe", icon: "pi pi-users", label: "Minha equipe", curto: "Equipe", perfis: ["consultor"] },
    { id: "simulador", caminho: "/simulador", icon: "pi pi-calculator", label: "Simulador", curto: "Simulador", perfis: AREA_INVESTIDOR },
    { id: "extratos", caminho: "/extratos", icon: "pi pi-list", label: "Extratos", curto: "Extratos", perfis: AREA_INVESTIDOR },
    // bloqueados com selo "em breve", no fim da lista (depois de Premiações, que nem abre)
    { id: "assistente", caminho: "/assistente", icon: "pi pi-sparkles", label: "Assistente IA", curto: "Assistente", perfis: AREA_INVESTIDOR, emBreve: true },
];

export type GrupoMenu = { id: "admin" | "investidor"; titulo: string | null; icone: string; itens: ItemMenu[] };

/**
 * Menu em blocos. Para o admin: "Administração" (telas só dele) e "Área do investidor" (o que investidores e
 * consultores veem). Os outros perfis têm um bloco só, sem título.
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

export const menuDoPerfil = (perfil: Perfil) => MENU.filter((m) => m.perfis.includes(perfil));

/** Página do caminho (independe do perfil) — o bloqueio é decidido depois. */
export const paginaDoCaminho = (caminho: string): PageId | null => MENU.find((m) => m.caminho === caminho)?.id ?? null;

export const podeVer = (perfil: Perfil, pagina: PageId) => menuDoPerfil(perfil).some((m) => m.id === pagina);

export const caminhoDe = (pagina: PageId) => MENU.find((m) => m.id === pagina)!.caminho;

export const inicioDoPerfil = (perfil: Perfil) => (perfil === "admin" ? "/admin/cadastros" : "/");
