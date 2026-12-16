# Redesign ELEV Invest — logo ELEV + verde neon

Referência visual: canvas **"ELEV Invest — nova interface"** no Claude Design
(https://claude.ai/artifact/D6JdWBRaBTeR4HKRA8uK12), com três páginas: Acesso e cadastro,
Investidor e consultor, Super administrador.

## Estado

| Etapa | O que é | Situação |
|---|---|---|
| 1 | Tema global (paleta, fontes, vidro, pílulas, fundo vivo, brilho no título) | **feita** |
| 2 | Componentes compartilhados | **feita** (cartão do menu incluído) |
| 3 | Telas existentes no visual novo | **feita** (ver "Etapa 3 — o que foi feito") |
| 4 | Telas e regras que precisam de back-end | a fazer (parte já feita, ver abaixo) |

## Etapa 1 — o que mudou (feita)

- `src/styles/elev-tema.css` (novo): carregado **depois** de `elev-prime.css`. Troca a paleta pelas
  variáveis `--elev-*` e ajusta cards (vidro fosco), menu, botões (pílula), campos, tags,
  o brilho verde do título (`.elev-titulo`) e o fundo vivo (`.elev-fundo-vivo`).
  Para voltar ao visual anterior, basta tirar o import dele em `src/main.tsx`.
- `src/components/FundoVivo.tsx` (novo): brilhos dourado/verde/cobre, pó de ouro e reflexo de luz.
  Montado uma vez em `App.tsx`, atrás do `.elev-shell`. Só CSS (transform/opacity).
- `src/main.tsx`: importa Poppins (500/600/700) via `@fontsource/poppins` e o `elev-tema.css`.
  A CSP do `vercel.json` (`font-src 'self'`) não deixa usar o Google Fonts; por isso a fonte vai no bundle.
- `src/components/PageHeader.tsx`: título da página com `className="elev-titulo"` (30px, Poppins 600).
- `index.html`: `theme-color` = `#050504`.
- `package.json`: nova dependência `@fontsource/poppins`. **Rode `npm install` antes de subir.**
- `tests/ui/paginas.spec.ts`: o teste "item ativo do menu acompanha a página" agora espera o menu
  carregar antes de conferir se o botão está visível (havia uma corrida que a fonte nova expôs).

Acessibilidade: quem ativa "reduzir movimento" no sistema vê o fundo e o título parados.
No celular o fundo usa metade das partículas.

## Etapa 2 e Visão geral — o que já foi feito

- `components/LoteIcone.tsx` (novo): ícones de traço dos lotes (ouro, carro, escavadeira, prédio), na cor do texto.
- `AlocacaoCard.tsx`: cartão "Carteira" (subtítulo "Crowdfunding"), barra colorida, "Percentuais de exemplo",
  cada lote num cartãozinho com ícone dourado, valor em R$ e % da carteira. Sem total grande e sem "Ver extrato".
- `data.ts`: cores dos lotes = AU `#FAD26A`, AUTO `#B9773E`, MOBI `#9DAA5C`, IMB `#EFE3C6`.
- `Equipe.tsx`: árvore da rede em organograma (desktop ≥ 761px); no celular continua a lista recuada.
  Mantém `role=tree/treeitem` e os botões "Abrir/Fechar indicados de …".
- `IconRail.tsx`: item "Premiações · EM BREVE" (não clicável, só para quem não é admin; some com o menu em barra ≤ 1024px).
- `components/AportesRecentes.tsx` (novo): faixa "Últimos aportes na ELEV" no pé do gráfico. **Hoje com valores de exemplo**
  (escrito "valores de exemplo" na tela). Trocar pela lista real do banco, com iniciais (LGPD).
- `PageHeader.tsx`: com `saudacao`, o h1 vira a linha dourada pequena ("VISÃO GERAL") e a saudação aparece grande com brilho.
- `Toolbar.tsx` (`simples`): na Visão geral só "Invista aqui" (neon com brilho) e "Saque agora". Depósito e seletor de mês
  ficaram só na Rentabilidade.
- `KpiCard.tsx` (`visao`): sem ícones, números 28px, "Rendimento mensal" em verde, 4º cartão "Vencimento do contrato" (data + "mês X de 12").
- `PatrimonioChart.tsx` (`titulo`, `compacto`, `rodape`): "Evolução do investimento", linha neon, ponto final dourado,
  legenda aportado / hoje / no vencimento. "Me explica" foi para o gráfico da Rentabilidade.
- `Premiacoes.tsx`: selo "Em breve" no título, cartões tracejados com ícones SVG e "Bloqueado".
- Tabela "Movimentações recentes" saiu da Visão geral (o extrato fica em Extratos).
- Testes atualizados: `painel.spec.ts` (Depósito, calendário e gráfico agora na Rentabilidade; título "Carteira";
  prêmios "Bloqueado") e `recursos.spec.ts` ("Me explica" na Rentabilidade).

## Paleta

| Papel | Cor | Variável |
|---|---|---|
| Fundo | `#050504` | `--elev-bg` |
| Superfície / card | `#0D0E0A` (vidro: `rgba(13,14,10,0.62)` + `blur(18px)`) | `--elev-card`, `--elev-vidro` |
| Borda | `rgba(247,240,220,0.12)` | `--elev-border` |
| Texto | `#F7F5EE` | `--elev-text` |
| Texto secundário | `#A7A398` | `--elev-muted` |
| Dourado da logo (marca, seções, indicação, lotes, prêmios) | `#FAD26A` | `--elev-gold` |
| Verde neon (ação principal, ganhos, item ativo) | `#18FF00` | `--elev-neon`, `--elev-green` |
| Texto sobre o neon | `#02220A` | `--elev-on-neon` |
| Erro / recusa | `#FF8A80` | `--elev-red` |
| Lotes | AU `#FAD26A` · AUTO `#B9773E` · MOBI `#9DAA5C` · IMB `#EFE3C6` | — |

| Dourado forte (bordas, hover) | `#E2BA5C` | `--elev-gold-strong` |
| Fundo dourado suave (selos, ícones) | `rgba(250,210,106,0.12)` | `--elev-gold-bg` |
| Texto sobre o dourado | `#1A1406` | `--elev-on-gold` |
| Verde claro (brilho do título) | `#8CFF7F` | — |

Gradientes:
- Brilho do título (`.elev-titulo`): `linear-gradient(100deg, #F7F5EE 0%, #F7F5EE 42%, #8CFF7F 47%, #18FF00 50%, #8CFF7F 53%, #F7F5EE 58%, #F7F5EE 100%)`,
  `background-size: 250% 100%`, animação de 7s.
- Ícone de lote: `linear-gradient(150deg, rgba(250,210,106,0.22), rgba(250,210,106,0.05))`, borda `rgba(250,210,106,0.40)`.
- Fundo da página: brilhos `radial-gradient` dourado (canto superior direito, 0.07) e verde (canto inferior esquerdo, 0.04) sobre `#050504`.

Medidas: cards com raio 18–20px e borda 1px; cards de lote/prêmio raio 14–16px; ícones de lote 46px; KPI 28px; saudação 34px.
Fontes: títulos e números em **Poppins** (500/600/700); texto em **Inter** (já vem do tema).
Botões: pílula (raio 999px). Ação principal: fundo neon, texto `#02220A`, brilho `0 0 28px rgba(24,255,0,.3)`.

## Mapa: tela do canvas → arquivo do projeto

| Canvas | Arquivo(s) |
|---|---|
| Componente — Menu lateral | `components/IconRail.tsx`, `components/BottomNav.tsx`, `navegacao.ts` |
| Investidor — Visão geral | `App.tsx` (overview), `components/KpiCard.tsx`, `PatrimonioChart.tsx`, `AlocacaoCard.tsx`, `Premiacoes.tsx` |
| Investidor — Meus investimentos | `App.tsx` (investimentos), `components/Aportes.tsx` |
| Investidor — Rentabilidade | `components/Fechamento.tsx`, `RentabilidadeLotes.tsx`, `Tabelas.tsx` |
| Investidor — Assistente | `components/Assistente.tsx` |
| Investidor — Simulador | `components/Simulador.tsx` |
| Investidor — Extratos | `components/Tabelas.tsx` |
| Investidor — Saque agora | **novo** |
| Consultor — Minha equipe | `components/Equipe.tsx` |
| Todos — Configurações | `src/paginas/Configuracoes.tsx` (feito na Etapa 4) |
| Admin — Cadastros | `paginas/AdminCadastros.tsx` |
| Admin — Rede completa | `components/Equipe.tsx` (modo admin) |
| Admin — Comissões | `paginas/AdminComissoes.tsx` |
| Admin — Saques | **novo** |
| Admin — Lotes da carteira | `src/paginas/AdminLotes.tsx` (feito na Etapa 4) |
| Login / Cadastro / Criar senha / Privacidade | `components/Login.tsx`, `paginas/Convite.tsx`, `DefinirSenha.tsx`, `Privacidade.tsx` |

## Etapa 2 — componentes compartilhados

1. **Menu lateral**: mesmo menu para os três perfis. Admin com o bloco dourado "Administração"
   (Cadastros, Rede completa, Comissões, Saques, Lotes da carteira). Itens bloqueados com selo
   "em breve": **Premiações** e **Assistente IA** (nesta ordem, no fim da lista). Card "Indique e ganhe"
   para investidor e "Seu link de indicação" para consultor. "Configurações" destacado quando aberto.
2. **KpiCard**: valor em Poppins 26px; cor do valor por papel (neon para ganho, dourado para marca).
3. **Ícones dos lotes** (SVG de traço, dourados): barras de ouro, carro, escavadeira, prédio.
   Copiar os SVGs do canvas (artboard Admin — Lotes da carteira).
4. **Faixa "Últimos aportes na ELEV"**: rolagem contínua. **Só com aportes reais do banco**,
   iniciais em vez de nome (LGPD). Sem aportes suficientes, esconder a faixa.
5. **Árvore da rede** (Minha equipe): você no topo, nível 1 e nível 2 ligados por linhas douradas,
   ponto verde = conta ativa. Até 2 níveis (o que gera comissão).

## Etapa 3 — telas existentes

Seguir o canvas tela a tela. Pontos que mudam texto (atualizar os testes junto):
- Visão geral: carteira com **valor em R$ e % de cada lote**; faixa de últimos aportes abaixo do gráfico.
- Assistente: tela inteira bloqueada ("Assistente com IA — Em breve"), conteúdo desfocado ao fundo.
- Login, Cadastro, Criar senha: painel esquerdo com o vídeo `elev-painel-login.mp4`
  (Downloads; 23s, loop, sem áudio, 4,7 MB) e a mensagem trocando com o vídeo:
  0–6s ouro · 6–11,5s veículos · 11,5–17s maquinário · 17–22,5s imóveis.
  Colocar o vídeo em `public/brand/` (a CSP só aceita mídia do próprio site).

## Etapa 3 — o que foi feito

- **Acesso** (`PainelAcesso.tsx` + `Login`, `Convite`, `DefinirSenha`): vídeo à esquerda só a partir de 901px,
  mensagens trocando com o vídeo, pausa com "reduzir movimento". Cadastro com cartões "Como você quer participar?".
  Criar senha mostra as regras (8+ caracteres, letra e número, diferente do e-mail), conferidas também na API.
- **Meus investimentos** (`MeusInvestimentos.tsx`): indicadores, "Meus contratos" e "Novo aporte" na própria página
  (o antigo diálogo `Aportes.tsx` saiu). "Invista aqui" no cabeçalho leva ao cartão.
- **Rentabilidade** (`RentabilidadeMes.tsx`): seletor de mês no cabeçalho, barras do acumulado, "O que mudou",
  lançamentos e documentos para baixar. **O antigo "Fechamento" virou esta tela**; "Me explica" saiu.
- **Assistente IA**: decisão do dono, **página toda bloqueada** ("Em breve") com a conversa desfocada e inerte ao fundo;
  no menu, último item, com selo.
- **Simulador** e **Extratos** (`Simulador.tsx`, `Extrato.tsx`): extrato em PDF gerado no navegador (`src/pdf.ts`, sem biblioteca).
- **Minha equipe** (consultor): árvore com você no topo, cartão "Um link, a pessoa escolhe" (copiar, WhatsApp, gerar novo)
  e "Minhas comissões" com selos por posição. A árvore mostra todos que estão abaixo de você: os consultores, os
  investidores (embaixo de quem os indicou, sem filhos) e os cadastros enviados pelo link que ainda esperam aprovação
  ("Em análise", borda tracejada). Ninguém de fora da sua rede aparece.
- **Link geral do admin:** quem entra por ele fica ligado ao admin que criou o link. O admin recebe comissão como um
  consultor e aparece como raiz na Rede completa. Na aprovação, ele pode passar a pessoa para um consultor.
- **Admin — Cadastros**: indicadores, "Links de cadastro" e "Nova conta" no cabeçalho (o link geral fica num diálogo),
  abas em pílula, coluna Origem, CPF mascarado na lista. A análise **continua em diálogo** (não no painel lateral do canvas)
  para manter o fluxo e os testes de aprovação.
- **Admin — Rede completa** (`paginas/AdminRede.tsx`): busca, "Expandir tudo", painel do consultor escolhido
  (consultores diretos, investidores captados, capital captado, comissão do mês) e "Exportar rede" (CSV).
- **Admin — Comissões**: indicadores do mês, simulação ao lado da distribuição do aporte escolhido, tabela
  "Aportes registrados" e "Exportar pagamentos" (CSV do que cai no mês).
- **Menu lateral**: cartão "Seu link de indicação" (consultor, copia o link) e "Indique e ganhe" (investidor, explica
  que é preciso conta de consultor). Só no computador.

## Etapa 4 — back-end

Já feito pela outra sessão (conferir): prazo de 12 meses, comissão sobre o rendimento
(migração `0007_aporte_direto_e_comissao_rendimento`), aporte direto ELEV sem comissão, link único.

Feito:
- **Saque agora** (investidor, `/saque`, tela 11): disponível = rendimentos creditados + capital de contratos vencidos − saques
  não recusados; Pix na chave CPF ou e-mail do titular; prazo de até 2 dias úteis, taxa R$ 0 (`REGRAS_SAQUE` em
  `server/src/modulos/saques/servico.ts`). Admin e consultor veem a tela com dados de exemplo, sem registrar.
  Os pedidos entram no Extrato (aba Saques).
- **Saques** (admin, `/admin/saques`, tela 17): fila Pendentes/Aprovados/Pagos/Recusados, "Aprovar e pagar",
  recusa com motivo (o valor volta ao disponível), exportar fila em CSV. Migração `0008_saques`.
  Tipo Comissão já existe na tabela, mas o consultor ainda não pede saque de comissão.
- Na API de testes (`npm --prefix server run e2e`) o Ivo tem também um aporte de jun/2026, com R$ 3.600 para sacar.
- **Configurações** (todos os perfis, `/configuracoes`, tela 13; migração `0009_configuracoes`, API `/api/conta`):
  perfil (e-mail, celular e endereço editáveis; nome, CPF e nascimento não), troca de senha (os outros aparelhos saem),
  aparelhos conectados com "Desconectar", chave Pix preferida (CPF ou e-mail do titular, pede a senha; o saque já
  vem com ela), preferências de notificação (guardadas; nada é enviado ainda), "Baixar meus dados" (JSON) e pedidos
  de encerramento e de revogação do consentimento (ficam pendentes em `pedidos_titular`; falta a tela do admin para
  tratá-los). Verificação em duas etapas e "Trocar foto" ficam para depois (2FA com selo "Em breve").
  O botão Configurações do menu e o sino (leva a Notificações) passaram a funcionar.
- **Lotes da carteira** (admin, `/admin/lotes`, tela 18; migração `0010_lotes`, API `/api/admin/lotes` e `/api/carteira`):
  um lote por tipo (AU, AUTO, MOBI, IMB) e ciclo, código gerado ("LOTE AU 1226"), descrição, aberto/fechado e
  percentuais salvos de uma vez (os abertos precisam somar 100%). O cartão "Carteira" do investidor e o relatório da
  Rentabilidade leem o ciclo vigente (o mais recente já iniciado); enquanto não fecha 100%, mostram "em montagem".
  A demonstração abre AU 30%, AUTO 35%, MOBI 15% e IMB 20% em 12/2026. A faixa "últimos aportes" continua de exemplo.
- **Contrato por aporte** (migração `0011_contratos`): o aporte que o investidor registra entra como
  "Aguardando pagamento" e só rende, entra no saldo de saque, na carteira e gera comissão depois que o admin clica
  "Confirmar pagamento" (em Comissões › Aportes registrados). Aporte lançado pelo admin já entra ativo.
  O contrato em PDF é gerado no servidor (`server/src/shared/pdf.ts`; minuta de simulação, CPF mascarado, dados da
  empresa a preencher) e sai igual para investidor e admin; o admin anexa o PDF assinado e o investidor baixa em
  Meus contratos. A demonstração confirma os aportes de exemplo.
- **Envio do acesso**: onde o admin recebe o link de criar senha (aprovação, nova conta, novo link), há
  "Enviar por WhatsApp" (abre com a mensagem pronta; o cadastro não pede celular, então o admin escolhe o contato)
  e "Enviar por e-mail" (abre o e-mail endereçado à pessoa). Envio automático depende de um serviço de e-mail/WhatsApp.
- **Árvore da Rede completa (admin)**: sem o ponto solto de quem não tem indicados; os investidores aparecem
  dentro do ramo do consultor captador (com o capital em contratos ativos) e os diretos da ELEV num grupo
  "Direto ELEV"; a busca acha consultor ou investidor. Ficou em lista de árvore (funciona no celular); o formato
  organograma não foi feito.
- **Saque de comissão (consultor)**: "Sacar comissões" na Minha equipe abre a mesma tela de saque; o disponível é a
  parcela inicial (na data do aporte) mais as mensais já creditadas, só de aportes confirmados, menos os saques não
  recusados. O pedido entra na fila do admin como "Comissão".

Falta:
- Tela do admin para tratar os pedidos LGPD (encerramento e revogação) gravados em `pedidos_titular`.

Cada item em commit próprio, com testes de API e de tela.

## Instruções para quem for continuar o código

1. **Uma sessão por vez** no projeto, para um não sobrescrever o outro.
2. Referência visual: as imagens `01`–`18` (pasta "ELEV telas do design") e o código-fonte de cada tela em `fontes/*.dc.html`
   (cores, tamanhos e textos exatos). Seguir a imagem; onde houver dúvida, vale o `.dc.html`.
3. **Não mexer no que já está feito** (Etapa 1, Etapa 2 e Visão geral acima), a não ser para corrigir.
4. Cores e fontes: usar sempre as variáveis `--elev-*` de `src/styles/elev-tema.css`; não escrever cor solta no componente.
   Estilos novos vão em `elev-tema.css`, separados por comentário de seção.
5. Ícones: reaproveitar `LoteIcone.tsx`; ícones novos em SVG de traço (stroke 1.8, `currentColor`), como no design.
6. Textos com `[DATA]`, `[VALOR]`, `[N]` ou `[PRÊMIO]` no design são marcadores: usar o dado real do sistema.
7. Celular e tablet: o design é de desktop. Manter o que já funciona no celular (barra inferior, lista recuada da rede)
   e conferir com os testes `pw` nos três tamanhos.
8. Acessibilidade: manter os nomes dos botões e papéis (`role`) que os testes usam; animações param com "reduzir movimento".
9. Telas novas (Saque, Saques do admin, Lotes, Configurações) precisam de API e migração: ver Etapa 4.
10. Antes de subir: `npm install`, `npm run build` e `npx playwright test` (tudo passa desde as Configurações).
11. A faixa de últimos aportes e o Assistente: decisão pendente do Gustavo sobre como bloquear o Assistente
    (só a IA, a página toda levando o Fechamento mensal para a Rentabilidade, ou tudo).
