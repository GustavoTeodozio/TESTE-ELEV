import { useEffect, useRef } from "react";
import { Avatar } from "primereact/avatar";
import { Button } from "primereact/button";

export type PageId = "overview" | "investimentos" | "rentabilidade" | "assistente" | "equipe" | "simulador" | "extratos";

const itens: { id: PageId; icon: string; label: string }[] = [
    { id: "overview", icon: "pi pi-home", label: "Visão geral" },
    { id: "investimentos", icon: "pi pi-wallet", label: "Meus investimentos" },
    { id: "rentabilidade", icon: "pi pi-chart-line", label: "Rentabilidade" },
    { id: "assistente", icon: "pi pi-sparkles", label: "Assistente" },
    { id: "equipe", icon: "pi pi-users", label: "Minha equipe" },
    { id: "simulador", icon: "pi pi-calculator", label: "Simulador" },
    { id: "extratos", icon: "pi pi-list", label: "Extratos" },
];

export const IconRail = ({ page, onChange }: { page: PageId; onChange: (p: PageId) => void }) => {
    const navRef = useRef<HTMLElement>(null);

    // em telas menores o menu vira uma faixa que rola para o lado: mantém o item ativo à vista
    useEffect(() => {
        const nav = navRef.current;
        if (!nav || nav.scrollWidth <= nav.clientWidth) return;
        const ativo = nav.querySelector<HTMLElement>("[aria-current=page]");
        if (!ativo) return;
        const alvo = ativo.offsetLeft - (nav.clientWidth - ativo.offsetWidth) / 2;
        nav.scrollTo({ left: Math.max(0, alvo), behavior: "smooth" });
    }, [page]);

    return (
        <nav ref={navRef} className="elev-rail" aria-label="Navegação principal">
            <div className="elev-logo">
                {/* logo completo no menu lateral; só o "V" na barra do topo (tablet) */}
                <img className="elev-logo-completo" src="/brand/elev-logo.png" alt="ELEV Investing" width={280} height={105} />
                <img className="elev-logo-simbolo" src="/brand/elev-v.png" alt="ELEV Investing" width={40} height={40} />
            </div>
            {itens.map((item) => (
                <Button
                    key={item.id}
                    icon={item.icon}
                    label={item.label}
                    text
                    aria-current={page === item.id ? "page" : undefined}
                    className={`elev-rail-btn ${page === item.id ? "is-active" : ""}`}
                    onClick={() => onChange(item.id)}
                />
            ))}
            <div className="elev-rail-spacer" />
            <Button icon="pi pi-cog" label="Configurações" text className="elev-rail-btn" />
            {/* volta para a tela de login (só visual: não há sessão a encerrar ainda) */}
            <Button icon="pi pi-sign-out" label="Sair" text className="elev-rail-btn elev-rail-sair" onClick={() => window.location.assign("/login")} />
            <Avatar label="UD" shape="circle" size="large" aria-label="Usuário demo" />
        </nav>
    );
};
