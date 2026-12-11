import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { PrimeReactProvider, addLocale, locale } from "primereact/api";
import "primereact/resources/themes/lara-dark-green/theme.css";
import "primeicons/primeicons.css";
import "@fontsource/poppins/500.css";
import "@fontsource/poppins/600.css";
import "@fontsource/poppins/700.css";
import "./styles/elev-prime.css";
import "./styles/elev-tema.css";
import { Raiz } from "./Raiz";
import { SessaoProvider } from "./sessao";

addLocale("pt-BR", {
    firstDayOfWeek: 0,
    dayNames: ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"],
    dayNamesShort: ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"],
    dayNamesMin: ["D", "S", "T", "Q", "Q", "S", "S"],
    monthNames: ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"],
    monthNamesShort: ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"],
    today: "Hoje",
    clear: "Limpar",
});
locale("pt-BR");

/**
 * Correção de acessibilidade global: o Dropdown do PrimeReact põe `aria-activedescendant` no <div> raiz
 * quando está focado (atributo não permitido ali e apontando para "dropdownItem_-1", que não existe).
 * O campo focável de verdade é o <input> interno, que já se anuncia sozinho.
 */
const PT_GLOBAL = { dropdown: { root: { "aria-activedescendant": undefined } } };

createRoot(document.getElementById("root")!).render(
    <StrictMode>
        <PrimeReactProvider value={{ ripple: true, pt: PT_GLOBAL }}>
            <SessaoProvider>
                <Raiz />
            </SessaoProvider>
        </PrimeReactProvider>
    </StrictMode>,
);
