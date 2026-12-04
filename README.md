# ELEV Invest — painel com PrimeReact

Vite + React 19 + TypeScript + **PrimeReact 10** (licença MIT) com o tema `lara-dark-green`
ajustado para marinho escuro + verde em `src/styles/elev-prime.css`.

```bash
npm install
npm run dev
```

## Componentes PrimeReact usados

| Tela | Componente |
|---|---|
| Barra lateral de ícones | `Button` (text + tooltip), `Avatar` |
| Busca / notificações | `IconField`, `InputIcon`, `InputText`, `Badge` |
| 3 / 6 meses | `SelectButton` |
| Intervalo de datas | `Calendar` (selectionMode="range", locale pt-BR) |
| Cards de indicador | `Tag` |
| Evolução patrimonial | `Chart` (área com degradê, Chart.js) |
| Movimentações / operações | `DataTable` + `Column` + paginação |
| Alocação coletiva | `MeterGroup` |
| Simulador | `InputNumber` (BRL), `Slider`, `Checkbox`, `Chart` (linha) |

## Por que a v10 e não a v11?

A PrimeReact 11 virou um conjunto de primitivos **sem estilo** e com licença PrimeUI
(gratuita só para empresas pequenas, paga acima disso). A v10 é MIT, já vem com tema escuro
e tem `Chart`, `DataTable` e `MeterGroup` prontos, que é o que esta tela usa.

Dados fictícios em `src/data.ts`.
