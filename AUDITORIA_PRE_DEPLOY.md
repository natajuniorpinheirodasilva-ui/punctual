# Auditoria pré-deploy — Punctual (bizly)

Data: 11/12/2026 · Commit auditado: `46e21df` (main) · Escopo: `bizly-api` (Go), `bizly-frontend` (Next.js 16),
`deploy/`, `render.yaml`, histórico do git. Nenhum arquivo do código foi alterado nesta auditoria.

Ferramentas usadas: `git grep` e `git log` (segredos no histórico), `npm audit --omit=dev`, `govulncheck` (Go),
varredura das licenças em `node_modules`, leitura manual das rotas, do middleware, das migrations e dos componentes.

---

## 1. Resumo executivo

**Nota de prontidão: 7/10**

| Severidade | Quantidade |
|---|---|
| CRÍTICA | 2 |
| ALTA | 4 |
| MÉDIA | 6 |
| BAIXA | 9 |

**Veredito: BLOQUEADO PARA DEPLOY** até resolver os 2 itens críticos. Os dois se resolvem em poucas horas: subir a
versão do Next e publicar a identificação do fornecedor. A base de segurança é boa:
- RLS no Postgres isola as empresas;
- toda consulta SQL usa parâmetros;
- as senhas usam argon2id e o JWT fixa o HS256;
- a sessão fica em cookie HttpOnly com SameSite e Secure;
- os logs não gravam dados pessoais;
- o dinheiro é guardado em centavos inteiros.

Os itens ALTA tratam de ambiente e operação (dependências, script de deploy, backup) e devem ser resolvidos antes
de abrir para clientes pagantes.

---

## 2. Prioridade zero (bloqueadores)

| # | Item | Onde | Correção |
|---|---|---|---|
| C1 | Next.js 16.3.5 com CVE crítica (RCE em `next/og`) e envenenamento de cache em self-hosted | `bizly-frontend/package.json:17` | `npm i next@16.5.1` (ou mais novo), rodar `tsc`, `eslint` e `build` |
| C2 | Sem identificação do fornecedor (nome, CPF/CNPJ, endereço) no site | `Footer.tsx`, `messages/*.json` → `legal.terms`/`legal.privacy` | Publicar nome, documento e endereço (físico ou eletrônico) no rodapé e no topo de Termos e Privacidade |

---

## 3. Detalhamento por pilar

### Pilar 1 — Segurança da informação

**C1 · CRÍTICA · Dependência vulnerável: Next.js**
- Arquivo: `bizly-frontend/package.json:17`
- Trecho: `"next": "16.3.5",`
- Risco: `npm audit` aponta GHSA-vcvr-r3jv-pc5j (execução remota de código em `next/og` ImageResponse; o projeto usa
  `src/app/opengraph-image.tsx`), GHSA-4jqv-mc3x-m676 (envenenamento de cache de páginas SSG/ISR em self-hosted, que
  é exatamente o deploy em VPS) e GHSA-3w37-wq28-93x7. A imagem OG é estática, o que dificulta a exploração do RCE,
  mas o cache poisoning se aplica diretamente.
- Correção: `npm install next@16.5.1` (correção indicada pelo `npm audit`), depois `npx tsc --noEmit`, `npx eslint`,
  `npm run build` e um teste rápido das páginas públicas.

**H1 · ALTA · Biblioteca padrão do Go com 4 vulnerabilidades alcançáveis**
- Arquivos: toolchain local (`go1.27.4`) e `deploy/oracle/setup.sh:11`
- Trecho: `GO_VERSION="1.27.4"`
- Risco: `govulncheck` encontrou GO-2026-7052, GO-2026-7051, GO-2026-7049 (`net/http`) e GO-2026-7038
  (`encoding/json`, alcançável pelo parse do JWT em `internal/auth/token.go:45`). São negações de serviço por consumo
  de CPU ou memória, todas corrigidas em `go1.27.5`.
- Correção: instalar Go 1.27.5 localmente, trocar `GO_VERSION="1.27.5"` no `setup.sh` (e no `render.yaml`/Dockerfile,
  se fixarem versão) e rodar `go vet`, `go test` e `govulncheck` de novo.

**H4 · ALTA · CLI de desenvolvimento nas dependências de produção**
- Arquivo: `bizly-frontend/package.json:23`
- Trecho: `"shadcn": "^4.21.4",`
- Risco: o `shadcn` é o CLI que gera componentes e não é usado em tempo de execução. Por estar em `dependencies`, ele
  arrasta para o servidor `hono`, `@hono/node-server`, `cross-spawn` (CRÍTICA no Windows), `body-parser`, `undici`,
  `zod`, `systeminformation` e outros. Isso responde por 14 dos 18 alertas do `npm audit --omit=dev`.
- Correção: `npm uninstall shadcn && npm install -D shadcn`, depois `npm audit fix`. Rodar `npm audit --omit=dev` de
  novo: devem sobrar só `next` e `sharp`.

**M1 · MÉDIA · Sem Content-Security-Policy nas páginas**
- Arquivo: `bizly-frontend/next.config.ts:20-27`
- Trecho:
  ```ts
  headers: [
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  ],
  ```
- Risco: só o `/sw.js` tem CSP. Hoje não há XSS conhecido: os únicos `dangerouslySetInnerHTML` são JSON-LD com `<`
  escapado. Ainda assim, sem CSP, uma falha futura de XSS no painel roda sem barreira. O token não vaza (o cookie é
  HttpOnly), mas o script poderia agir em nome do usuário.
- Correção: adicionar um CSP básico em `/:path*`, por exemplo
  `default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`.
  Testar com `Content-Security-Policy-Report-Only` primeiro; o Next precisa de `'unsafe-inline'` sem nonce.

**M3 · MÉDIA · Processamento de imagem pesado e sem limite de concorrência**
- Arquivo: `bizly-api/internal/httpapi/pictures.go:25` e `:70`
- Trecho: `pictureMaxSide   = 4096` / `cr, cg, cb, ca := src.At(sx, sy).RGBA()`
- Risco: um PNG de 2 MB com 4096×4096 pixels ocupa cerca de 64 MB ao ser decodificado, e o redimensionamento
  percorre cerca de 16 milhões de pixels por `At()`, levando cerca de 1 s de CPU. Só usuários logados enviam fotos,
  mas vários envios simultâneos podem pressionar uma VPS de 4 GB.
- Correção: baixar `pictureMaxSide` para `2048` (o navegador já manda 256 px) e reutilizar um semáforo como o
  `exportGate` (`newExportGate(2, …)`) em volta de `normalizePicture`.

**L1 · BAIXA · `.gitignore` da raiz não ignora `.env`**
- Arquivo: `.gitignore:9`
- Trecho: `Thumbs.db` (o arquivo termina aí, sem regra para `.env`)
- Risco: `bizly-api/.env` e `bizly-frontend/.env*` estão protegidos pelos `.gitignore` das próprias pastas, mas um
  `.env` criado na raiz ou em `deploy/` seria commitado. O histórico está limpo: nenhum `.env`, chave privada ou
  segredo real foi encontrado em `git log --all`.
- Correção: acrescentar `.env`, `.env.*` e `!.env.example` ao `.gitignore` da raiz.

**L2 · BAIXA · Origem de CORS fixa em localhost**
- Arquivo: `bizly-api/internal/httpapi/middleware.go:22`
- Trecho: `const allowedOrigin = "http://localhost:3000"`
- Risco: em produção o navegador fala com a API pela mesma origem (rewrite do Next), então o CORS não é usado. Mesmo
  assim, a API responde `Access-Control-Allow-Origin` para `localhost:3000` em produção. Sem `Allow-Credentials`, o
  impacto é nulo, mas a configuração confunde.
- Correção: só aplicar o `cors` quando `APP_ENV != "production"`.

**L3 · BAIXA · Login devolve o token também no corpo JSON**
- Arquivo: `bizly-api/internal/httpapi/auth.go:320`
- Trecho: `writeJSON(w, http.StatusOK, loginResponse{AccessToken: token, TokenType: "bearer", User: user})`
- Risco: o navegador já recebe o token em cookie HttpOnly. Com o token também no corpo, um XSS na página de login
  conseguiria lê-lo, o que anula parte da proteção do HttpOnly.
- Correção: não enviar `AccessToken` quando a requisição vem do navegador (o `Origin` bate com o site), ou remover o
  campo se nenhum outro cliente usa (os testes e2e usam cookie).

**L4 · BAIXA · Endpoint público de imagens sem limite de taxa**
- Arquivo: `bizly-api/internal/httpapi/router.go:190`
- Trecho: `mux.HandleFunc("GET /api/v1/public/pictures/{kind}/{id}", s.handleGetPicture)`
- Risco: é uma leitura por chave primária, com cache `immutable` e no máximo 300 KB. Ainda assim, alguém poderia
  martelar a rota e consumir banda.
- Correção: aplicar `s.publicReads.allow(s.clientIP(r))` ou um limitador próprio mais folgado (ex.: 600/min).

**Itens verificados sem problema:**
- **Injeção:** nenhum SQL montado com string; todas as consultas usam `$n`. Não há `exec.Command`, `eval` nem
  `new Function`.
- **Autenticação:**
  - JWT com `WithValidMethods(["HS256"])` e expiração;
  - `JWT_SECRET` com no mínimo 32 caracteres, conferido na subida;
  - `APP_ENV=production` liga o cookie `Secure` (`setup.sh:58`, `render.yaml:14`);
  - admin protegido por 2FA, `Sec-Fetch-Site` e cookie `SameSite=Strict`.
- **IDOR:** RLS em todas as tabelas por empresa, mais testes de isolamento (`rls_isolation.py`). As fotos são
  escritas pelo id do token.
- **CSRF:** sessão em `SameSite=Lax`, e as mutações usam JSON com `PUT`/`POST`/`DELETE`, que outro site não consegue
  disparar com o cookie.
- **Erros:** a API responde só com `code` e `detail` genéricos; os stack traces ficam no log.
- **Upload:** o tipo é conferido pelo conteúdo real (`image.DecodeConfig`), com limite de 2 MB, e a imagem é
  recodificada. Não há caminho de arquivo envolvido, então não há risco de path traversal.

### Pilar 2 — LGPD e privacidade

**C2 · CRÍTICA · Fornecedor não identificado**
- Arquivos: `bizly-frontend/src/components/Footer.tsx`; textos `legal.terms` e `legal.privacy` em
  `bizly-frontend/messages/*.json`
- Risco: o Decreto 7.962/2013, art. 2º, I e II (comércio eletrônico), e a LGPD, art. 9º, II (identidade do
  controlador), exigem nome, CPF ou CNPJ e endereço visíveis. Sem isso, a oferta e a política de privacidade ficam
  irregulares (item 1 do `docs/LEGAL.md`).
- Correção: enquanto não houver CNPJ, publicar nome completo, CPF (ou só a cidade/UF e um endereço eletrônico, se a
  sua leitura jurídica aceitar) e um e-mail de contato. Quando abrir a ME, trocar por razão social e CNPJ. Rodapé e
  topo dos Termos e da Privacidade.

**M2 · MÉDIA · Aceite dos termos sem registro**
- Arquivo: `bizly-api/internal/httpapi/auth.go:16` (`registerRequest`) e `:121` (`handleRegister`)
- Risco: o cadastro mostra "ao criar a conta você concorda com os Termos…", mas não grava quando a pessoa aceitou
  nem qual versão. Numa disputa, não há prova do aceite da versão vigente.
- Correção: coluna `users.terms_accepted_at timestamptz` e `terms_version text` (migration nova), preenchidas no
  `handleRegister` com a versão atual (ex.: a data de `legal.updated`). Ao mudar os termos, pedir novo aceite no
  login.

**M5 · MÉDIA · Exclusão da conta só por pedido ao suporte**
- Arquivos: não existe rota `DELETE` de conta nem de empresa (`bizly-api/internal/httpapi/router.go`)
- Risco: a LGPD, art. 18, VI, garante a eliminação. Atender por e-mail é aceito, mas o prazo de resposta (15 dias,
  art. 19) passa a depender de processo manual (item 8 do `docs/LEGAL.md`).
- Correção: no mínimo, um procedimento escrito (SQL revisado de exclusão por empresa) e o canal na política. Melhor:
  "Excluir minha conta" em Configurações > Conta, só para o dono, com senha e confirmação, apagando a empresa (as
  tabelas têm `ON DELETE CASCADE`) e mantendo `access_logs` pelos 6 meses do Marco Civil.

**M6 · MÉDIA · Transferência internacional descrita de forma vaga**
- Arquivo: texto `legal.privacy` em `bizly-frontend/messages/*.json` (item 6 do `docs/LEGAL.md`)
- Risco: a LGPD, art. 33, exige informar para onde vão os dados. O provedor da VPS (e Neon, Render e Netlify, no kit
  grátis) pode estar fora do Brasil.
- Correção: depois de escolher a VPS, nomear o provedor e o país na política. Se for fora do Brasil, citar a base
  legal (cláusulas contratuais do provedor).

**L6 · BAIXA · Portabilidade só em PDF**
- Risco: a LGPD, art. 18, V, pede formato interoperável. O PDF atende parcialmente (item 9 do `docs/LEGAL.md`).
- Correção: exportar clientes e atendimentos em CSV (mesmas rotas de PDF, `?format=csv`).

**L9 · BAIXA · Conta grátis abandonada guardada para sempre**
- Risco: a LGPD, art. 15 e 16, prevê o término do tratamento (item 11 do `docs/LEGAL.md`).
- Correção: definir uma regra (ex.: aviso aos 12 meses sem login e exclusão aos 13) e escrevê-la na política.

**Mapa de dados pessoais:**

| Dado | Quem | Onde |
|---|---|---|
| Nome, e-mail, senha (hash argon2id), foto | Dono e equipe | `users`, `user_photos` |
| Nome, telefone, e-mail, observações | Clientes do negócio | `customers`, `appointments.client_name` |
| Telefone e endereço do negócio, logo | Empresa | `companies`, `company_logos` |
| IP, porta e data/hora | Login, agendamento, reset | `access_logs` (6 meses) |
| Assinatura de push (URL do serviço de push) | Aparelhos | tabela de push |

Não há CPF, RG, dado de saúde ou cartão.

**Logs:** nenhum `logger.*` grava e-mail, telefone, senha ou token. O log de requisições grava o modelo da rota
(`logRoute`), nunca o caminho real. O frontend não tem `console.log` em `src/`.

**Terceiros:**
- Não há analytics, pixel, Sentry nem similares.
- As fontes vêm do `next/font/google`, que as baixa durante o build e as serve pelo próprio site, então o visitante
  não faz requisição ao Google.
- Os links `wa.me` são abertos pelo próprio usuário.
- O web push manda o nome do cliente e o serviço ao serviço de push do navegador (FCM, Mozilla, Apple), mas
  criptografado de ponta a ponta (RFC 8291), sem leitura pelo intermediário.

### Pilar 3 — Propriedade intelectual e licenças

**Licenças npm:** 576 MIT, 49 ISC, 28 Apache-2.0, BSD, 3 MPL-2.0 (copyleft fraco por arquivo, sem efeito em SaaS
sem modificação). **Nenhuma GPL, AGPL ou SSPL.**

**L8 · BAIXA (informativo) · `@img/sharp-*` com LGPL-3.0 (libvips)**
- Arquivo: `bizly-frontend/node_modules/@img/sharp-win32-x64/package.json` (dependência transitiva do Next)
- Risco: a LGPL exige permitir a troca da biblioteca quando o software é **distribuído**. Num SaaS, nada é
  distribuído e o sharp roda no servidor como biblioteca dinâmica. Sem risco prático.
- Correção: nenhuma. Se um dia distribuir o software (instalação na máquina do cliente), manter a libvips como
  biblioteca separada.

**Go:** pgx (MIT), goose (MIT), golang-jwt (MIT), argon2id (MIT), fpdf (MIT), webpush-go (MIT), embedded-postgres
(MIT), lib/pq (MIT), xi2/xz (domínio público), x/image e x/text (BSD). Sem copyleft.

**Ativos:**
- As fotos da landing são do Unsplash (licença comercial, sem atribuição exigida), listadas em
  `public/landing/CREDITS.md`.
- Os prints da landing são do próprio produto.
- As fontes vêm do Google Fonts (OFL), e os PDFs usam a fonte Go (BSD).
- Não há comentários indicando código copiado.

### Pilar 4 — Defesa do consumidor e dark patterns

- **Dinheiro:** guardado em centavos `bigint`. As comissões são calculadas no banco com
  `round(... * bps / 10000.0)`. O `float64` aparece só na borda do JSON (`centsToAmount`, `amountToCents` com
  `math.Round`). Sem erro de arredondamento acumulado.
- **Cobranças ocultas:**
  - o extra de R$ 0,15 por agendamento acima da cota só vale se o dono ligar a opção (`PUT
    /settings/booking/overage`), e a tela de uso mostra o custo;
  - sem a opção ligada, o link pausa.
- **Cancelamento:** ainda não existe assinatura pelo sistema (pagamento manual). Ao integrar o Asaas:
  - o "Cancelar assinatura" tem que ficar na mesma tela de "Assinar", sem etapas extras (CDC, art. 6º, III e IV);
  - informar o direito de arrependimento de 7 dias (art. 49) nos termos.
- **Idempotência:**
  - marcar um plano como pago é protegido pela chave primária `(subscription_id, month_start)` em
    `client_plan_payments`;
  - agendamentos duplicados são barrados por exclusão de horário no banco.

**L7 · BAIXA · Clique duplo em "Marcar pago" pode responder 500**
- Arquivo: `bizly-api/internal/httpapi/clientplans.go:670-690`
- Trecho: `if exists { return newHTTPError(http.StatusConflict, errClientPlanAlreadyPaid) }` seguido de `INSERT`
- Risco: duas requisições simultâneas passam pelo `exists` e a segunda bate na chave primária. Não há cobrança
  dupla (a transação é desfeita), mas o usuário vê "erro interno".
- Correção: tratar a violação de unicidade (`23505`) como `errClientPlanAlreadyPaid` (409).

### Pilar 5 — Acessibilidade (LBI / WCAG)

**M4 · MÉDIA · Janelas sem Esc e sem foco preso**
- Arquivos (13 janelas `fixed inset-0 z-50`), por exemplo:
  - `bizly-frontend/src/app/dashboard/schedule/_components/AppointmentForm.tsx`
  - `bizly-frontend/src/app/dashboard/clients/page.tsx`
  - `bizly-frontend/src/app/dashboard/services/page.tsx`
  - `bizly-frontend/src/components/FeedbackButton.tsx`
- Risco:
  - só o `SiteMenu` e o `NotificationBell` tratam a tecla `Escape`;
  - nas outras janelas, quem usa teclado não fecha com Esc, e o Tab sai da janela para a página de trás;
  - 3 janelas não têm `role="dialog"` (10 de 13 têm).
  - Fere o WCAG 2.1.2 (sem armadilha de teclado é ok, mas o foco escapa) e o 2.4.3 (ordem do foco).
- Correção: um componente `Modal` único, com `role="dialog"`, `aria-modal`, Esc fecha, foco inicial no primeiro campo
  e foco devolvido ao botão que abriu, usado por todas as janelas. O `@base-ui/react` já instalado tem `Dialog` pronto.

**L5 · BAIXA · Marcar horário clicando na grade só funciona com mouse**
- Arquivo: `bizly-frontend/src/app/dashboard/schedule/_components/CalendarView.tsx:156`
- Trecho: `<div key={col.key} onClick={e => handleColumnClick(col, e)} title={t("calendar.clickToBook")}`
- Risco: `div` clicável sem `role` nem `tabIndex`. Existe um caminho alternativo (botão "Novo agendamento" e os
  horários livres da lista), então o impacto é baixo.
- Correção: manter a grade e deixar o botão "Novo agendamento" como caminho principal para quem usa teclado.
  Opcionalmente, `aria-hidden` na área de clique.

**Itens verificados sem problema:**
- todas as `<Image>` e `<img>` têm `alt` (as fotos de perfil usam `alt=""` junto do nome visível);
- os botões só de ícone têm `aria-label` ou `title`;
- os rótulos estão associados aos campos;
- a hierarquia de títulos está correta;
- as cores passam no contraste AA (auditoria de 10/12).

### Pilar 6 — Arquitetura, custos e operação

**H2 · ALTA · Script de deploy só funciona em ARM**
- Arquivo: `deploy/oracle/setup.sh:48`
- Trecho: `curl -fsSL "https://go.dev/dl/go${GO_VERSION}.linux-arm64.tar.gz" -o /tmp/go.tgz`
- Risco: a decisão atual é uma VPS paga, e a maioria é x86_64. Nela, o binário ARM do Go não roda e o `setup.sh`
  falha no meio, com o servidor configurado pela metade.
- Correção: detectar a arquitetura, por exemplo
  `ARCH=$(dpkg --print-architecture)` (`amd64` ou `arm64`), e usar `go${GO_VERSION}.linux-${ARCH}.tar.gz`. Revisar
  o restante do script (repositório do Node e do Caddy) no mesmo sentido.

**H3 · ALTA · Backup só no próprio servidor**
- Arquivo: `deploy/oracle/backup.sh:9-11`
- Trecho:
  ```sh
  pg_dump --format=custom --file="$FILE.tmp" bizly
  find "$DIR" -name 'bizly-*.dump' -mtime +14 -delete
  ```
- Risco: se o disco ou a conta da VPS for perdida, perde-se o banco e todos os backups juntos. Para um SaaS que guarda
  a agenda e o caixa de terceiros, a perda de dados é também um incidente da LGPD (art. 46 e 48).
- Correção: depois do `pg_dump`, enviar uma cópia criptografada para fora (`rclone copy` para Backblaze B2 ou
  Cloudflare R2, com `age` ou `gpg` antes do envio) e **testar a restauração** num banco vazio uma vez antes de abrir.

**Itens verificados sem problema:**
- **Paginação:**
  - clientes e lançamentos com `LIMIT/OFFSET`;
  - agenda limitada a 93 dias e a `maxAppointmentsInRange`;
  - histórico do cliente com `clientHistoryLimit`;
  - 25 consultas com `LIMIT` na API.
- **N+1:**
  - as listas usam `JOIN` ou subconsulta por chave primária;
  - as fotos da equipe vêm numa subconsulta por linha sobre PK, barata.
- **Chamadas externas:**
  - só o web push faz chamada para fora, com `http.Client{Timeout: 10s}` e limitado aos aparelhos da empresa;
  - o servidor HTTP tem `ReadHeaderTimeout` 5 s, `ReadTimeout` 30 s e `WriteTimeout` 60 s;
  - o `serverApi.ts` usa `AbortSignal.timeout(8000)`.
- **Laços:**
  - a recorrência de agendamento é limitada a 6 meses;
  - os PDFs são limitados por plano e por um semáforo (`exportGate`).
  - Não há chamada de LLM, SMS ou e-mail pago.
- **Rate limit:** login por IP e por e-mail, cadastro, página e agendamento públicos.

---

## 4. Checklist de ação (do maior risco para o menor)

1. [x] **C1** Atualizar o `next` para 16.5.1 ou mais novo; `tsc`, `eslint`, `build`. **Feito (11/12):** next 16.5.1; `npm audit` com 0 vulnerabilidades.
2. [x] **C2** (feito 14/12; dados só no servidor, `NEXT_PUBLIC_PROVIDER`) Publicar a identificação do fornecedor (nome, CPF/CNPJ, endereço eletrônico) no rodapé, nos Termos e na
   Privacidade.
3. [x] **H4** Mover o `shadcn` para `devDependencies` e rodar `npm audit fix`; conferir com `npm audit --omit=dev`. **Feito (11/12):** `shadcn` em devDependencies, `npm audit fix`.
4. [x] **H1** Go 1.27.5 local e no `setup.sh`; rodar o `govulncheck` de novo. **Feito (11/12):** `go 1.27.5` no `go.mod`, Dockerfile e `setup.sh`; `govulncheck` sem achados.
5. [x] **H2** `setup.sh` detectar `amd64`/`arm64` antes de baixar o Go (e o resto). **Feito (11/12):** detecta `amd64`/`arm64`; swap de 2 GB em máquina pequena.
6. [ ] **H3** Cópia criptografada do backup fora da VPS e uma restauração testada. **Código pronto (11/12):** cópia gpg + rclone; falta criar o bucket, o `/etc/bizly/backup.env` e testar a restauração.
7. [x] **M1** CSP em todas as páginas (começar em modo report-only). **Feito (11/12):** aplicada direto (não report-only), testada em /, /login, /register e /docs sem bloqueios.
8. [x] **M2** Gravar data e versão do aceite dos termos no cadastro. **Feito (11/12):** `users.terms_accepted_at` e `terms_version`.
9. [x] **M6** Nomear o provedor da VPS e o país na política de privacidade. **Feito (14/12):** Hostinger, Brasil.
10. [x] **M5** Procedimento (ou botão) de exclusão da conta. **Feito (11/12):** `deploy/oracle/delete-account.sql`, testado.
11. [x] **M3** `pictureMaxSide` 2048 e semáforo no processamento de imagem.
12. [x] **M4** Componente `Modal` único com Esc e foco. **Feito (11/12):** hook `useDialogA11y` nas folhas e formulários (as confirmações simples ainda não).
13. [ ] **L1–L9** Itens baixos, quando der (feitos 11/12: L1, L2, L3, L4, L6, L7, L9): `.gitignore` da raiz, CORS só em desenvolvimento, token fora do corpo do
    login, limite no endpoint de imagens, 409 no "Marcar pago" duplicado, CSV de portabilidade, regra de contas
    abandonadas.
