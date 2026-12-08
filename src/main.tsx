import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { PrimeReactProvider, addLocale, locale } from "primereact/api";
import "primereact/resources/themes/lara-dark-green/theme.css";
import "primeicons/primeicons.css";
import "./styles/elev-prime.css";
import App from "./App";
import { Login } from "./components/Login";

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

createRoot(document.getElementById("root")!).render(
    <StrictMode>
        <PrimeReactProvider value={{ ripple: true }}>
            {/* rota simples: /login mostra a tela de entrada; o resto, o painel */}
            {window.location.pathname.replace(/\/$/, "") === "/login" ? <Login /> : <App />}
        </PrimeReactProvider>
    </StrictMode>,
);
