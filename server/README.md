# API da ELEV Investing

Backend separado do frontend. Ele cuida de:
- contas, perfis e sessões;
- convites e cadastros;
- rede de consultores;
- aportes e comissões;
- documentos de identificação.

**Pagamentos:** o aporte é pago pela InfinitePay (Pix ou cartão) ou confirmado à mão pelo admin. O saque é registrado no sistema e o Pix é feito pelo admin, fora do sistema.

## Rodar localmente

```bash
cd server
npm install
cp .env.example .env      # opcional: sem .env valem os padrões
npm run seed:demo         # cria a rede de demonstração (uma vez)
npm run dev               # API em http://127.0.0.1:3333
```

Na raiz, rode `npm run dev` para o frontend em http://localhost:5173. O Vite repassa `/api` para a porta 3333; para mudar o destino, use `API_URL`.

Contas da demonstração (`seed:demo`):

| Perfil | E-mail | Senha |
| --- | --- | --- |
| Administrador | admin@elev.demo | admin-demo-2026 |
| Consultora A | ana@elev.demo | demo12345 |
| Consultor B (indicado por A) | bruno@elev.demo | demo12345 |
| Consultora C (indicada por B) | carla@elev.demo | demo12345 |
| Investidores | igor@ (de C), ivo@ (de B), iara@ (de A) `elev.demo` | demo12345 |

Cada investidor tem um aporte simulado de R$ 100.000. Esses três aportes são os cenários de conferência das comissões: R$ 12.500, R$ 11.000 e R$ 8.000.

## Scripts

| Script | O que faz |
| --- | --- |
| `npm run dev` | API com recarga automática; aplica as migrações e cria o admin inicial (`ADMIN_EMAIL`/`ADMIN_SENHA`) |
| `npm run migrar` | só aplica as migrações pendentes |
| `npm run seed:demo` | rede de demonstração (recusa rodar com `NODE_ENV=production`) |
| `npm test` | testes de integração (banco em memória): os 6 itens de verificação |
| `npm run e2e` | API descartável para os testes de interface (Playwright) |
| `npm run cifrar-documentos` | cifra documentos gravados antes da criptografia (idempotente) |
| `npm run typecheck` | checagem de tipos |

## Arquitetura

```
src/
  app.ts            monta o Fastify: plugins, erros em JSON, rotas
  main.ts           entrada: migra, cria admin inicial, escuta
  config.ts         variáveis de ambiente validadas (zod)
  contexto.ts       dependências injetadas: { db, armazenamento, config }
  db/
    conexao.ts      único ponto que conhece o banco (hoje SQLite)
    tipos.ts        tipos das tabelas (Kysely)
    migracoes/      0001_contas_e_sessoes, 0002_convites_e_solicitacoes, 0003_aportes_e_comissoes,
                    0004_seguranca_cadastro, 0005_link_geral,
                    0006_links_gerais_por_tipo
  armazenamento/    Armazenamento (interface), DiscoPrivado, camada de criptografia, antivírus (clamd)
  modulos/          um módulo por assunto: servico.ts (regras) + rotas.ts (HTTP)
    auth/           login, sessão em cookie httpOnly, guardas por perfil, definir senha
    contas/         criação manual, edição de perfil/indicador, links de senha
    cadastros/      dados pessoais (validação), solicitações, aprovação idempotente
    convites/       links "Convidar consultor" e "Indicar investidor" + links gerais da ELEV
    rede/           árvore relativa a quem vê, prevenção de ciclos
    comissoes/      Modelo A revisado (função pura) + aportes simulados
    documentos/     guardar/ler documento com auditoria
    admin/          rotas da área administrativa (todas exigem perfil admin)
  shared/           erros, CPF, validação, ids, senha, datas, arquivos, auditoria
```

As regras ficam nos `servico.ts` e recebem o `Contexto`; as rotas só traduzem HTTP. Por isso o mesmo serviço roda nos testes (banco em memória) e em produção, e trocar o banco ou o armazenamento não mexe nas regras.

### Decisões

- **Dinheiro em centavos (inteiros) e taxas em pontos-base** (500 = 5%, 50 = 0,50%): sem erro de arredondamento de ponto flutuante. O cálculo fica em `comissoes/modelo-a.ts`, uma função pura testada à parte. As taxas usadas ficam gravadas em cada linha de `comissoes_simuladas`, então o histórico não muda se o plano mudar.
- **Rede:** uma coluna `usuarios.indicador_id`. Para consultor, é quem o convidou; para investidor, o consultor captador. Ninguém tem mais de um indicador direto. Autoindicação é barrada no banco (`CHECK`). Ciclos são barrados no serviço, que sobe a cadeia antes de gravar. A árvore sai de uma CTE recursiva (`WITH RECURSIVE`), que funciona igual no Postgres.
- **Aprovação idempotente:** aprovar de novo devolve a mesma conta e o mesmo vínculo. Se já existir conta com o mesmo CPF ou e-mail, ela é reaproveitada, sem criar uma segunda. Índices únicos parciais impedem duas solicitações pendentes com o mesmo CPF ou e-mail.
- **Sem e-mail por enquanto:** na aprovação ou na criação manual, a API devolve ao administrador um link de uso único (72 h) para a pessoa criar a senha.

## Segurança

**Rotas**
- Toda rota fora de `/api/auth/*`, `/api/convites/*` e `/api/status` exige sessão.
- `exigir(...perfis)` recusa com 401 (sem login) ou 403 (perfil errado). Tudo em `/api/admin/*` é só para admin.
- As regras de dono também ficam no servidor: o consultor vê só a própria rede e o investidor só os próprios aportes.

**Cadastro por convite**
- **Validação no servidor:** CPF com dígitos verificadores, e-mail, data, UF, CEP e campos obrigatórios. Todos os erros voltam juntos, inclusive o do documento.
- **Convite:** o código é aleatório e vale `CONVITE_DIAS` (30). O consultor pode gerar um link novo, e o antigo para na hora; o admin pode revogar os links de um consultor. O indicador vem do convite, nunca do formulário.
- **Links gerais da ELEV:** dois links do admin, sem indicador, para divulgar separados (ex.: um grupo de consultores e outro de investidores): "Cadastro de consultores" e "Cadastro de investidores". Ficam em Cadastros, valem `CONVITE_GERAL_DIAS` (90) e cada um pode ser trocado sem afetar o outro (o anterior para na hora). O perfil pedido vem do link. Na aprovação o admin confirma o perfil e escolhe o indicador, que é opcional; um investidor sem consultor só recebe aportes simulados depois que o admin informar o captador na conta. Cadastros que vieram pelo convite de um consultor mantêm o indicador do convite, e a API recusa trocá-lo.
- **Limites (no banco, valem para várias instâncias):**
  - 30 envios por hora por IP, contados antes de ler o arquivo;
  - 5 cadastros gravados por IP por dia;
  - 30 por link de consultor por dia;
  - `LIMITE_CADASTROS_GERAL_DIA` (200) por link geral por dia.

  Acima disso, a API responde 429.
- **Resposta neutra:** se o CPF ou o e-mail já têm conta ou cadastro em análise, a resposta é idêntica à de sucesso (201 com protocolo) e nada é gravado. O formulário público não revela quem é cliente; a tentativa fica na auditoria (`cadastro.duplicado_ignorado`).
- **Consentimento LGPD:**
  - o aceite do aviso de privacidade (`/privacidade` no frontend) é obrigatório;
  - a solicitação guarda versão, data, IP e navegador, e a conta herda o registro na aprovação;
  - na criação manual, o admin declara que o titular autorizou (`consentimento_origem = declarado_admin`).

**Documento de identificação**
- O tipo é conferido pelos bytes (JPG/PNG/WEBP/PDF, até 5 MB). SVG, GIF ou um arquivo renomeado são recusados.
- **Antivírus:** se `CLAMAV_HOST` estiver configurado, o arquivo passa pelo ClamAV antes de ser gravado. Se o antivírus estiver fora do ar, o envio é recusado (503); nada é gravado sem verificação.
- **Criptografia em repouso:** AES-256-GCM com `DOCUMENTOS_CHAVE`, aplicada como uma camada sobre o armazenamento, então vale também para o Supabase Storage. Quem acessa só o disco ou o bucket não lê os documentos, e qualquer alteração no arquivo é detectada.
- **Leitura:** só admin. O download sai com `no-store` e CSP `sandbox`, e cada acesso fica na auditoria.
- **Privacidade:** a rede mostra só nome, nível, status e número de indicados.

**Sessão e login**
- Token aleatório num cookie `httpOnly` + `SameSite=Lax` (`Secure` em produção). O banco guarda só o hash e a sessão expira em `SESSAO_HORAS`.
- Senhas com scrypt.
- Limite de falhas no banco: 8 por e-mail+IP e 30 por IP, a cada 15 min. A tabela guarda só hashes das chaves, sem e-mail ou IP legível.

**HTTP**
- **Helmet:** CSP `default-src 'none'`, `frame-ancestors 'none'`, `nosniff`, `no-referrer`, CORP `same-origin`, HSTS em produção.
- **CORS:** só `APP_URL` e `CORS_ORIGENS`, com cookies.
- **CSRF:** pedidos POST/PATCH com `Origin` de fora dessa lista são recusados (403).
- **`TRUST_PROXY`:** desligado por padrão, para o IP dos limites não ser forjável pelo `X-Forwarded-For`. Ligue só atrás de um proxy conhecido.
- **Frontend (`vercel.json`):** CSP, `X-Frame-Options: DENY`, `no-referrer` (o link de senha leva o token na URL) e `Permissions-Policy`. `vite preview` aplica os mesmos cabeçalhos para conferir localmente.

**Ainda não implementado**
- Envio de e-mail e verificação do e-mail: depende de escolher um provedor (Resend, SES, SMTP).
- Reprocessar imagens para remover metadados.

## Supabase (Postgres)

A API usa o Postgres sempre que `DATABASE_URL` está definida. Sem ela, continua no SQLite (`DB_PATH`), que é o modo de desenvolvimento e dos testes.

1. No Supabase, abra **Connect** e copie a string do **Session pooler**. Ela funciona em servidores só com IPv4; a conexão direta exige IPv6. Coloque a senha do banco no lugar de `[YOUR-PASSWORD]`. Use essa string como `DATABASE_URL`.
2. As tabelas ficam no schema `elev` (`DB_SCHEMA`), **não** no `public`. O `public` é exposto pela API REST do Supabase com a chave publicável, e estes dados só podem ser lidos pela nossa API. O schema é criado sozinho na primeira conexão, e as migrações rodam quando a API sobe.
3. TLS: a conexão é sempre cifrada. Para também verificar o certificado do servidor, baixe-o em **Settings > Database > SSL Configuration** e coloque o conteúdo PEM em `DATABASE_CA` (quebras de linha como `\n` também valem).
4. A aprovação de cadastro trava a linha da solicitação (`SELECT ... FOR UPDATE`) no Postgres, para dois cliques simultâneos não criarem duas contas.
5. `npm run test:pg` roda os mesmos testes contra um Postgres real em memória (PGlite).

Próximos passos:

1. Documentos: implemente `Armazenamento` com o Supabase Storage num bucket **privado**, usando a service key só no servidor e lendo pela API, como hoje. Troque `new DiscoPrivado(...)` em `main.ts`. Até lá, os documentos ficam cifrados no volume `/data` do servidor.
2. Os limites de tentativas já ficam no banco (`limites_tentativas`) e funcionam com várias instâncias.
3. Guarde `DOCUMENTOS_CHAVE` num cofre de segredos e rode `npm run cifrar-documentos` se houver documentos antigos.
