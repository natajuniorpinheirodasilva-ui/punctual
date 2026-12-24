# Bizly — contexto do projeto

Atualizado em 03/12/2026. Resume as decisões tomadas até aqui, o estado do código e onde paramos.

- Requisitos completos (funcionais, regras de negócio, não funcionais, restrições):
  [Bizly — Requisitos do Produto](https://claude.ai/artifact/51wSdG644krroFyXh6E7sD)
- Tarefas: [TODO.md](TODO.md)
- Decisões pendentes do dono: [REVISAR.md](REVISAR.md)
- Histórico curto do que mudou: [PROGRESSO.md](PROGRESSO.md)
- Conformidade legal (LGPD, Marco Civil, CDC) e o que falta: [LEGAL.md](LEGAL.md)

## Onde paramos

- **24/12, branch `feat/settings-clarity`:** configurações reescritas e botão "Melhorar plano" no topo; pronto, sem commit.
  **Padrão das telas de configuração** (`settings/_components/ui.tsx`): `Card` > `Rows` > `Row` (nome e descrição à esquerda,
  controle à direita) ou `ToggleRow`. Interruptor salva na hora (otimista, volta se der erro); texto tem Salvar; aviso é `Note`.
  Descrição diz o que muda para o cliente ou a equipe, conferida no código: nada de texto que o código não faz.
- **17/12, branch `feat/pix-deposit`:** sinal por Pix manual (chave do próprio negócio, sem gateway), pronto e não publicado. Próximo do
  roadmap "ganhar equipes de 2 a 5 pessoas": lista de espera; lembrete automático depende da Meta.
- **15/12:** plano Dupla publicado.
- **15/12:** quatro planos e cadastro direto no Grátis, sem teste (ver "Planos"), e origem dos cadastros no `/admin`. Publicados em 15/12.
- **15/12, branch `feat/commission-rules`:** comissão por serviço e produto (Negócio), publicada em 15/12. Próximo do Negócio: fechamento do mês.

**Divulgação (15/12):** todo link divulgado leva `?ref=nome` (ex.: `/?ref=instagram`); o resultado está no `/admin`. Ferramenta ou
guia público novo ganha um `GuideLink` na tela do painel onde a dúvida aparece, nunca uma aba no menu (decisão do dono). Próximos: ferramenta "quanto cobrar
pelo corte"; "indique e ganhe" por último (decisão do dono).

**Sinal por Pix (17/12):** a reserva sem sinal fica `SCHEDULED` com `deposit_due_at`; vencida, é cancelada com `deposit_expired`.
Isso acontece em dois lugares: `expireDeposits` dentro da transação de cada agendamento pelo link (logo após `lockCompany`) e a tarefa
de fundo a cada minuto (`StartDepositExpiry`). A busca de horários já trata a reserva vencida como livre. O sino só aceita os `kind`
da restrição `notifications_kind_check`: tipo novo de aviso precisa de migration (o teste pegou isso).
Chave Pix CPF não é aceita (decisão do dono, 17/12): o Punctual não guarda CPF de ninguém.

**Pegadinha (14/12):** dentro de `WithTenant`/transação use sempre o `tx`, nunca `s.db` nem função que use `s.db` (ex.:
`loadSubscriptionFrom(ctx, tx, ...)`, não `loadSubscription`). Pedir outra conexão ali trava a API sob carga.

**Travas (14/12):** escrita que disputa algo da empresa (horário, estoque, cota, vaga do plano) começa a transação com
`lockCompany`. Tem que ser a primeira trava: em outra ordem, duas transações se travam e o usuário vê erro 500. Toda consulta em
`memberships` que decide quem vê ou recebe algo precisa de `removed_at IS NULL`.

**Imagens da landing:** ao trocar um arquivo, mude o nome dele. O Next guarda a versão otimizada em cache pela URL e continuaria
mostrando a antiga. Não apague `public/google2242d4a6245bd063.html` (verificação do Search Console) nem
`public/fcbf190ded97da0c4625242f11362834.txt` (chave do IndexNow, usada por `deploy/oracle/indexnow.sh`).

**Estilo do painel (14/12):** a classe `.panel` (globals.css) deixa os cantos retos em todo o painel, inclusive menus em portal.
Hover de algo clicável: `hover:bg-surface-hover` + `hover:text-link`; selecionado: `bg-primary text-white`; título: `font-display`.

**CI/CD (15/12):** `ci.yml` (push e PR) e `deploy.yml` (só testes; botão ou push na `main` com `AUTO_DEPLOY=true`). O GitHub não
entra na VPS: ela pergunta a cada 5 minutos qual commit passou e se atualiza (`deploy/oracle/pull-deploy.sh`, instalado à
mão em `/usr/local/sbin/bizly-pull-deploy`: mudou no repositório, reinstale). Antes era SSH e um terço falhava com 255.
O site roda de `/opt/bizly/web/current`, link para a pasta `a` ou `b`: o build vai para a que está parada e troca no fim
(`build.sh`). `.env.production.local` continua em `/opt/bizly/app/bizly-frontend` e é copiado a cada build.

**Produção (14/12):** VPS Hostinger, `punctual.com.br`, kit `deploy/oracle`. Segredos em `/etc/bizly/api.env`; dados do
site (`SITE_URL`, `NEXT_PUBLIC_PROVIDER`, `NEXT_PUBLIC_SUPPORT_EMAIL`) em `bizly-frontend/.env.production.local` no
servidor, lidos no build: mudou, rode `update.sh`. CPF do dono nunca vai para o repositório. O `Caddyfile` só é
reinstalado pelo `setup.sh`, não pelo `update.sh`. Falta: backup fora da VPS (H3), login por senha desligado no SSH.

**Asaas (14/12, ligado em produção, nenhum pagamento real ainda):** `billing.go` (rotas), `billingstate.go` (regras, sem I/O), `billingwebhook.go`,
`internal/asaas` (cliente). O webhook nunca muda nada sozinho: só manda reler as cobranças no Asaas (`syncBilling`), e uma
rotina faz o mesmo a cada 6 h. Trocar de plano cria outra assinatura (uma assinatura = um
plano) já com o cartão salvo da antiga, lido do Asaas na hora e nunca guardado nem posto no log. A chave começa
com `$`: no `.env` vai entre aspas simples. Chave do sandbox só em desenvolvimento e a real só em produção (a API recusa o
contrário). O stash "asaas wip (home PC, 07/12)" não foi usado e pode ser descartado quando isto estiver no ar.

**Auditoria pré-deploy (11/12):** tudo resolvido, menos o backup fora da VPS e os itens que foram para o TODO. O relatório
saiu do repositório (está no histórico do git). A próxima migration é 00050 (não existe 00044; o goose recusa um número menor que o último aplicado).

**Auditoria (09/12):** as 11 etapas feitas. Resumo e pendências em
PROGRESSO e REVISAR. Os testes de ponta a ponta ficam em `bizly-api/e2e/` (README lá dentro; `run_all.py` roda
todos em ~2 min contra a API de teste na 8091).

**Features novas (08/12), deploy parado:** clientes sumidos, cartão fidelidade, cliente fixo (série de agendamentos
com `series_id`) e aba Recursos (`companies.features_off`, liga/desliga ferramentas opcionais). Netlify saiu (cobra
crédito); Cloudflare fica para depois. Link de agendamento na barra lateral e Comanda com produtos feitos (`tabs.go`, migration 00030: o atendimento
guarda `products_cents`/`products_commission_cents`, mantidos por trigger; as somas de dinheiro usam
`price_cents + products_cents`). Pegadinha: trigger BEFORE DELETE em `appointments` não pode apagar itens (o trigger deles altera o agendamento e o Postgres dá erro 27000); por isso o estoque volta ali direto (migration 00031). Sem API paga externa por enquanto.

**Próximo (combinado em 09/12, o dono faz em casa):** parar de criar features e pôr gente usando.
1. Deploy na Cloudflare (o site está fora do ar desde que saiu da Netlify; ~2–3 h).
2. Em paralelo, com o dono: pedir a marca no INPI.
3. Beta com 5–10 barbeiros nos 30 dias grátis: medir quem volta e o que pedem (alguém pede lembrete ou caixa?).
4. Cobrança automática (Asaas) só quando alguém quiser pagar; antes, Pix manual.
Se for fazer mais uma feature antes: lembrete automático no WhatsApp (precisa da API paga da Meta, por isso esperou).

- Deploy: site na Netlify (grátis, uso comercial permitido), API no Render, banco no Neon. O repasse de `/api`
  com o segredo e o IP do visitante fica em `src/proxy.ts` (ativo só com `ORIGIN_SECRET`); não há mais `vercel.json`.

- Página pública nova: metadados por `pageMetadata` (`lib/seo.ts`; sem ele some a imagem da prévia) e entrada em
  `app/sitemap.ts`. Guia novo: `lib/guides.ts` + pasta em `app/guia`. Textos que só o painel usa ficam em `panelOnly`
  (`i18n/messages.ts`); componente público que usar um deles aparece sem texto.
- SEO: `SITE_URL` (frontend) define canonical, sitemap e prévia; páginas privadas levam `X-Robots-Tag: noindex`
  em `next.config.ts`. A landing é `components/landing/LandingPage.tsx` (também nas páginas por ramo); os planos
  em `PlansSection.tsx`. Pendências do dono em [MARKETING.md](MARKETING.md).

**Beta com barbeiros (desde 03/12):** o dono vai mandar para alguns barbeiros testarem; ninguém paga agora. Teste de
30 dias desde 09/12 (cota de 50 agendamentos pelo link no teste; foi 60 dias/300 no beta até 04/12), botão "Sugestão ou problema" (lido no admin) e primeiros passos
no painel. Agendamento pelo link avisa no sino do painel e por push no celular; o painel instala como app (PWA).
Cada agendamento tem o link do cliente (`/a/{token}`) para remarcar/cancelar, mandado nos "Lembretes de amanhã"
(toque abre o WhatsApp, sem API da Meta). Senha esquecida: o admin gera um link em `/admin` e manda por WhatsApp.
Resumo para quem chega agora: [README.md](../README.md).

**Próximo:** ouvir o beta. Depois: pagamento (gateway ainda não escolhido; montar trocável, começando pelo Asaas em
modo de teste, sem conta por enquanto; o teste é de 30 dias), colocar numa VPS (`deploy/oracle/` serve para qualquer Ubuntu) e visual do painel no
estilo da landing. Senha por e-mail só com SMTP; lembrete automático (API da Meta) adiado a pedido do usuário.

Feito em 02–03/12: no ar grátis para demonstração (Neon + Render + Netlify, substituído pela VPS em 14/12), área de admin com
2FA, página 404 própria (o /admin parece uma URL qualquer), link de agendamento só liga com horário, serviço e
profissional, e página pública de agendamento refeita em passos.

Antes disso (30/11–01/12): agendamento online com cota, configurações, PDFs, comissões, financeiro, equipe, agenda,
serviços, clientes, planos, idiomas, segurança (sessões, cookie HttpOnly, argon2id), landing e tema claro/escuro.

O que o cliente pediu (conversa com um barbeiro em 30/11): pagaria **R$ 80/mês** pela lista principal e **até R$ 150**
com lembrete no WhatsApp e link para o cliente marcar sozinho. Preços decididos em 01/12 (VPS de ~R$ 54/mês,
break-even com 2 clientes); validar com mais 3 ou 4 donos de negócio.

Paginação (referência para as próximas listas): offset com `?page=&limit=&q=`, `limit` padrão 20 e máximo 100,
resposta `pageResponse[T]` (`{"items", "total", "page", "limit"}`), busca com `searchPattern` (escapa `%` e `_`),
`count(*)` com o mesmo filtro na mesma transação, `ORDER BY ... , id DESC` para ordem estável.

## Produto

- **Marca: Punctual** (07/12; antes "Horim", trocado porque horim.app é um concorrente igual; antes ainda "Bizly"). Logo: "punctual" na fonte dos títulos com um ponto final vermelho; ícone: "p" branco com o ponto vermelho, fundo azul. O código
  continua com o codinome **bizly** (pastas, módulo Go, pacotes, banco `bizly_app`, cookies `bizly_session`, cabeçalho
  `X-Bizly-Admin`): não renomear. Texto visível usa `BRAND` (`bizly-frontend/src/lib/brand.ts`) e `brand.Name`
  (`bizly-api/internal/brand`); nos `messages/*.json` a marca está escrita por extenso.
  Domínio: `punctual.com.br` livre em 07/12 (`punctual.com`/`.app` ocupados). Existe um "Punctual" de agendamento lá fora (Capterra), sem presença no Brasil.

- **Nicho:** barbearias e salões com 1 a 15 profissionais (às vezes só o dono).
  Outros nichos (estética, pet, fretes) depois. Restaurante não: reserva por mesa é outro produto.
  O modelo de dados fica genérico: agendamento = tarefa com cliente, serviço, profissional e horário.
- **Quem usa:** dono e equipe. A página de agendamento para o cliente final entrou no escopo (plano de R$ 150), depois da agenda.
- **Escala:** precisa aguentar uma empresa com 100 profissionais e milhares de agendamentos por mês,
  com bons hábitos (paginação, índices, sem consulta por item, limites por plano), não com arquitetura especial.
- **Diferencial (hipótese):** custo de operação baixo (Go) + financeiro junto da agenda,
  "a agenda que mostra quanto você está ganhando". Validar conversando com pelo menos 5 donos de barbearia.
- **Mercados:** Brasil, União Europeia e América do Norte. Moedas BRL, USD, EUR e GBP.
- **Visual:** cores e fontes em `globals.css`, logo em `components/Logo.tsx`, ícone em `src/app/icon.svg`. Fotos reais de
  barbearia/salão na landing (`public/landing/`, créditos em `CREDITS.md`). Nunca prova social inventada.

## Planos

- Cobrança **mensal**, preço **fixo por plano**; o plano define o máximo de profissionais. Nunca limitar clientes,
  serviços nem agendamentos feitos no painel (só os que chegam pelo link têm cota; ver "Agendamento online").
- Cinco planos pagos (15/12, migrations 00045 e 00049): **Solo** R$ 49,90 (1 pessoa, 200 pelo link) · **Dupla** R$ 69,90 (2, 500; `DUO`) · **Equipe** R$ 99,90 (5, 1.000) ·
  **Equipe Plus** R$ 159,90 (15, 3.000; `TEAM_PLUS`) · **Negócio** R$ 179,90 (50, sem limite). O Plus custa quase o preço do
  Negócio de propósito, para o maior parecer a melhor compra. Nunca cobrar por pessoa extra.
- Começa no Dupla: relatório de comissão (`staff_reports`). No Equipe: comanda/produtos (`tabs`), planos de clientes (`client_plans`) e
  escolher o endereço do link (`custom_slug`). Só do Negócio: comissão por serviço/produto (`commission_rules`). Ainda não existem (só entram na página
  de preços quando existirem): fechamento do mês com vales, resultado por profissional, planilha para o contador.
- Básico, conta, dados (LGPD) e cancelamento são livres em todos. Quem desce de plano vê o que já tinha e não cria nada novo:
  `client_plans_keep` (todos os pagos) deixa o Solo cobrar e atender os assinantes que já tem; item de comanda aberta pode ser tirado.
  `plan_prices` aceita base + valor por profissional extra, mas hoje `per_staff_cents = 0`.
- **Plano Grátis** (08/12, para crescer por indicação): 1 profissional, agenda, clientes, serviços, link com 100
  agendamentos/mês e o rodapé "Agendamento por Punctual". Lembrete no WhatsApp, caixa (`/transactions`), planos de
  clientes e página sem o rodapé só nos pagos. Cobrança ainda manual (Pix) até alguém querer pagar.
- **Sem teste grátis** (15/12): o cadastro começa no Grátis (plano e status `FREE`, migration 00046) e os planos pagos valem ao pagar,
  com devolução em 7 dias. Quem escolhe um plano em `/precos` passa por `/register?plan=X` e cai no pagamento dele. Testes começados
  antes disso seguem até acabar (30 dias depois deste deploy); depois, o código de teste pode sair (ver TODO).
- Recursos com custo por uso (SMS, WhatsApp) entram como cota ou pacote extra, nunca ilimitados.
- Só BRL por enquanto: USD/EUR depois de abrir conta para receber em moeda estrangeira. A landing lê os preços da API.
- **Implementado** (migration `00002_plans.sql`): planos `SOLO`/`DUO`/`TEAM`/`TEAM_PLUS`/`BUSINESS`, preços por moeda em `plan_prices`
  (BRL preenchido pela `00010`), assinatura `FREE` criada no register.
- Acesso: `ACTIVE` e teste em andamento = tudo; `PAST_DUE` = tudo por 7 dias após `current_period_end`;
  teste vencido, `CANCELED` e `PAST_DUE` vencido = **plano Grátis** (migration 00026; conta nova já é gravada como `FREE`;
  nas outras a linha guarda o status real e `loadSubscription` responde `plan_id`/`status` `FREE`). Grátis com mais gente que `max_staff` = `team_paused`:
  só o dono usa; os outros levam 403 `auth.team_paused` no `requireAuth` (o front manda para `/paused`) e o link só
  agenda com o dono. Escrita bloqueada responde **402**,
  via `requireWriteAccess` (toda rota de escrita nova deve usar). Recurso pago: `requireFeature(feature, ...)` responde
  403 `plan.feature_unavailable`, e o front mostra `PaidFeature`. Regras puras em `accessFor`/`teamOverLimit`, com teste.
- O site é montado com a API antiga no ar, então plano ou preço novo leva até 5 min para aparecer depois do deploy (`getPlans`).
- e2e: `e2e/teamtrials` dá um teste do Equipe a cada cadastro do banco descartável; a conta nova de verdade é conferida em `paid_access.py`.
- Plano de cliente com o período de hoje sem pagamento: `planCoverage` não cobre e o agendamento online do assinante
  responde 409 `booking.plan_unpaid` (`planUnpaid`). Testes de ponta a ponta com plano precisam marcar o pagamento.
- `subscriptions` não tem RLS (webhooks leem sem empresa): filtrar sempre por `company_id`.
  O usuário `bizly_app` só pode ler `plans` e `plan_prices`.

## Idiomas

- **Implementado.** `next-intl`, inglês e pt-BR, sem idioma na URL: o idioma vem do cookie `NEXT_LOCALE`
  (gravado no login com o idioma da conta, ou pelo seletor) e, sem cookie, do idioma do navegador.
- Textos em `bizly-frontend/messages/en.json` e `pt-BR.json`, **sempre com as mesmas chaves**.
- A API responde erros como `{"code": "client.email_taken", "detail": "..."}`. Todos ficam em `bizly-api/internal/httpapi/errors.go`;
  **nunca mudar um código existente**. O frontend traduz com `useApiError()` (`src/lib/apiError.ts`) e cai no `detail` se não conhecer o código.
- Idioma salvo em `users.locale`; seletor de idioma (`LocaleSwitcher`) no menu da conta e nas páginas de login/cadastro.

## Regras já decididas

- **Central de ajuda** (`/docs`, textos em `messages/*.json` → `helpDocs`): recurso novo ou mudado entra lá também, em pt e en, com os mesmos rótulos das telas.

- **Dados pessoais:** só guardar o que alguma tela ou regra usa. Mudou o que é guardado, por quanto tempo ou com quem
  é compartilhado: atualizar a Política de privacidade (`legal.privacy`, data em `legal.updated`) e o [LEGAL.md](LEGAL.md).
  Log nunca leva URL, token, e-mail ou telefone (o log de requisições grava o modelo da rota).
- **Clientes:** nome obrigatório (1 a 120). Email e telefone opcionais, mas **ao menos um**.
  Email único por empresa, em minúsculas; vazio vira `NULL`.
- **Services:** serviço já usado em agendamento é **desativado** (`is_active = false`), não apagado.
  Duração de 5 a **480** minutos. Preço guardado em **centavos** (`price_cents`), convertido na entrada e na saída da API.
- **Permissões:** OWNER e ADMIN criam/editam serviços, configurações e financeiro; STAFF recebe 403.
  `requireAuth` confere **no banco**, a cada requisição, se a pessoa ainda é membro e lê o cargo atual (o token vale 7 dias
  e não serve para isso). `requireManager` só checa o cargo carregado. Ordem: `requireAuth(requireManager(requireWriteAccess(handler)))`.
- **Equipe:** remover alguém = `memberships.removed_at` (não apaga, para o histórico e a comissão). Consultas de membros
  ativos sempre com `removed_at IS NULL`. Uma conta pertence a uma barbearia só. Convite por link, token guardado como hash.
- **STAFF no frontend:** `useSession().isManager` esconde telas e valores; a regra de verdade é sempre da API.
- **Dinheiro sempre em centavos inteiros**, nunca `float`.
- **Financeiro:** faturamento = atendimentos **concluídos** (preço do agendamento, no dia em que acontecem, no fuso da
  empresa) + lançamentos de **entrada**; despesas = lançamentos de **despesa**; lucro = faturamento − despesas.
  Agendados/confirmados são "previsto", nunca faturamento. Regra única em `finance.go` (`sumMoney`, `handleAnalytics`).
  Lançamentos e agendamentos de meses futuros aparecem nos gráficos (até 12 meses à frente, marcados `future`),
  mas não entram no lucro do período: viram "programado".
- **Comissões:** percentual por profissional em `memberships.commission_bps` (pontos-base). Cada atendimento concluído
  guarda a sua em `appointments.commission_cents`, gravada por **trigger** no banco (não calcular no Go). Mudar o
  percentual não muda o passado, a não ser com `apply_from`. Comissões entram nas despesas (lucro já descontado).
  Exceções por serviço/produto em `commission_rules` (`commissionrules.go`, migration 00048): vencem o percentual geral (serviço) e o do
  produto. Taxa de um serviço: sempre pela função SQL `service_commission_bps`. A do produto é gravada no item da comanda na venda.
  Só o dono altera percentuais. Relatório exige o recurso `staff_reports` do plano (`hasFeature`); dono/admin veem
  todos (aba "Comissões" do Financeiro), STAFF vê só a própria linha ("Meus ganhos"). Inclui o previsto.
- **Agendamento online:** todos os planos, com cota mensal de agendamentos online (teste 50 no total do teste, Solo 200, Dupla 500, Equipe 1.000,
  Equipe Plus 3.000, Negócio sem limite/uso justo 5.000; `bookingquota.go`). Passou da cota: para, a não ser que o dono de um plano pago
  ative o pague pelo uso (0,15 na moeda da empresa por extra). Custo medido: ~3 ms e ~3 KB por agendamento.
  Rotas públicas sem token; a empresa vem do slug e tudo roda em `WithTenant`. A página dá
  404 sem motivo quando não pode existir. Horários calculados em `computeSlots` e **recalculados ao agendar**. Limite
  por IP (`rateLimiter` no `Server`) e campo-armadilha. Modelo e textos genéricos (qualquer negócio com horário).
- **Planos de clientes** (`clientplans.go`, migration 00023): mensalidade que o negócio vende ao cliente. Sem dinheiro
  passando por nós: o dono marca o mês como pago (`client_plan_payments` + entrada `SUBSCRIPTIONS`; apagar a entrada
  desmarca; `month_start` guarda o início do período). Opções por plano (migration 00025): `period` WEEK/FORTNIGHT/MONTH
  (`planPeriod`), `uses_per_period` (NULL = ilimitado), `max_per_week` (semana seg-dom, `calendarWeek`),
  `no_show_counts`, `commission_on_plan`. Ao criar/editar agendamento (painel e link), `planCoverage` liga ao plano
  (`client_subscription_id`, preço 0). Cancelado nunca conta. Comissão: o trigger usa
  `COALESCE(commission_base_cents, price_cents)`; no plano a base é o preço do serviço ou 0. Link pessoal do assinante (`planlinks.go`, `?plano=` na página de agendamento):
  token assinado (id da assinatura + `link_version`); "gerar outro" sobe a versão. `companies.plan_link_only` liga
  "plano online só pelo link pessoal". A página pública pede o contato primeiro e consulta
  `POST /public/booking/{slug}/plan` (mesma identificação do agendamento, nunca cria cliente, limite `planChecks`).
- **Agenda:** STAFF vê e altera a agenda de todos, mas a tela pede confirmação ao mexer no atendimento de um colega.
- **Exportações (PDF):** o período é sempre escolhido pelo usuário e limitado pelo plano (Solo 31 dias/1.500 linhas/
  30 PDFs por dia, Dupla 62/2.500/45, Equipe 93/4.000/60, Equipe Plus 186/6.000/90, Negócio 366/8.000/120; `exportLimitsByPlan`). O **teste grátis** tem os menores
  limites, qualquer que seja o plano: 31 dias/1.000 linhas/10 por dia (`trialExportLimits`) — a maioria dos cadastros
  fica no teste, então ele precisa custar pouco. Toda exportação nova: valida → `s.takeExportSlot` (fila: 2 por
  servidor, 1 por empresa, cota diária; 429 `export.busy`/`export.daily_limit`) → busca os dados. Custo medido:
  ~44 KB de memória por linha.

## Estado do código

**Backend (`bizly-api/`):** Go 1.27, `net/http`, PostgreSQL 17 embutido em desenvolvimento, migrations com goose,
RLS por empresa, usuário de banco `bizly_app` sem superpoderes.

As rotas estão todas em `internal/httpapi/router.go` (é a fonte de verdade; não mantenha lista aqui).

O backend Python foi removido. Para consultar uma regra antiga:
`git show python-backend-final:bizly-backend/app/api/appointments.py`

**Padrões do código** (seguir nos próximos recursos):
- Toda query de dados da empresa passa por `database.WithTenant(ctx, s.db, claims.CompanyID, func(tx pgx.Tx) error {...})`.
  Não precisa de `WHERE company_id`: o RLS filtra. Variável do resultado declarada **antes**, preenchida com `=` dentro.
- Nunca guardar estado de requisição em variável global (race condition entre goroutines).
- Entrada: struct `xxxInput` com métodos `normalize()` e `validate() error`; o update embute a struct de entrada.
- Erros do Postgres: `22P02` (UUID/enum inválido) → 404 ou 400; `23505` (único) → 400; `23503` (FK) → regra de negócio.
  `pgx.ErrNoRows` → 404. Tratar específicos **antes** do 500 genérico. `isNotFound(err)` cobre `ErrNoRows` e `22P02`.
- Erro criado **dentro** da transação: `return newHTTPError(status, errXxx)` (ou `&httpError{..., params}` para
  mensagens com valores); depois do `WithTenant`, `writeHTTPError(w, err)` escreve. Ver `appointments.go`.
- Datas/horas do usuário são do **fuso da empresa** (`loadCompanyPrefs` → `time.ParseInLocation`); o banco guarda UTC.
- Tabela com nomes diferentes do JSON (ex.: `duration_min`, `price_cents`): uma struct `xxxRow` com tags `db`
  e um método `response()` que converte (ex.: `centsToAmount`). Ver `services.go`.
- Respostas: `writeJSON` / `writeError(w, status, errXxx)`; o erro é um `apiError` declarado em `errors.go`
  (formato `{"code", "detail"}`). Erro novo = variável nova em `errors.go` + tradução nos dois `messages/*.json`.
  `validate()` devolve `apiError`, e o handler usa `asAPIError(err)`. Criar = 201, apagar = 204 sem corpo.
- Frontend: nenhum texto fixo na tela; tudo via `useTranslations`. Datas com o `locale` do `useLocale()`.
- Cores: texto azul é `text-link` (token `--primary-text`), nunca `text-primary`; `bg-primary` é só fundo de botão.
  No escuro os dois azuis diferem para ambos passarem de 4,5 (WCAG AA).
- Sempre tratar o `error` que uma função devolve.

**Frontend:** Next.js 16. Chama a API pelo próprio domínio: o rewrite `/api/*` (`next.config.ts`) leva para `API_URL`
(padrão `http://127.0.0.1:8080`, lido no build). A sessão é o cookie HttpOnly `bizly_session`, criado pela API.

## Ambiente e pegadinhas

- e2e no Windows: o `urllib` manda `Connection: close`, e aí a resposta de um pedido recusado antes de ler o corpo
  (401, 403, 413) se perde (`ConnectionResetError`). `e2e/winreset.py` mantém a conexão aberta, como um navegador: todo
  script novo importa ele. `notifications.py` falha sem as chaves VAPID.
- Fotos (`pictures.go`): o navegador manda JPEG quadrado; a API decodifica, recorta, reduz para 256 px e recodifica
  tudo (some metadado e arquivo forjado). URL com `?v=` muda a cada envio, então a imagem é cacheada para sempre.

- Busca de texto: use `search_text(coluna) ILIKE search_text($n)` (migração 00036, extensão `unaccent`, que é
  "trusted": o dono do banco cria sem superusuário, inclusive no Neon). Telefone fica com `ILIKE` puro.
- Postgres: `DELETE ... WHERE coluna` exige permissão de SELECT na coluna. Em tabela só de escrita (`access_logs`),
  liberar `SELECT (coluna)` só da usada no filtro.
- Primeira vez: `cp bizly-api/.env.example bizly-api/.env` e preencher as senhas do banco e o `JWT_SECRET`
  (mínimo 32 caracteres; gerar com `openssl rand -base64 48`).
- Rodar: `cd bizly-api && go run ./cmd/api`. O Postgres sobe junto.
- Porta 5433 presa depois de matar a API: `./.data/runtime/bin/pg_ctl.exe stop -D .data/pg -m fast`.
- Zerar o banco: apagar `bizly-api/.data/pg` (manter `cache` e `runtime`). Não há usuários reais.
- O banco embutido é criado em **UTF8** (`Encoding("UTF8")`). Um banco criado antes disso está em WIN1252 e quebra
  acentos: apagar `.data/pg` (nos dois PCs). A pasta de dados não pode ter acento no caminho.
- Testar com `curl` no Git Bash manda acentos fora do UTF-8 (vira `�`): para textos com acento, usar o frontend ou `node`.
- Depois de um `git pull` com dependência nova no frontend: `npm ci` em `bizly-frontend`.
- Teste de ponta a ponta com `next dev`: abrir por `http://localhost:PORTA`, não `127.0.0.1` (o Next dev bloqueia os
  scripts e a página não carrega dados). Só um `next dev` por pasta: com o do dono na 3000 aberto, o segundo não sobe.
- `next dev` bloqueia acesso de outros endereços (túnel, celular na rede): para isso usar `next start` (ver `deploy/local-tunnel`).
- Sem compilador C: nada de `-race`.
- Ao acrescentar textos em `messages/*.json`, **misture** no objeto existente (`o.x = {...o.x, novo}`): atribuir um
  objeto novo apaga as chaves que já existiam (aconteceu com `errors.staff.not_found`). Conferir chaves perdidas
  contra o `HEAD` antes de terminar. O mesmo vale para arquivo "novo": se o `git status` mostrar `M` num arquivo que
  você achou que estava criando (ex.: `slug_test.go`), ele já existia e foi sobrescrito.
- Teste de ponta a ponta batendo nos limites (login 10 por e-mail, agendamento 5 por IP...): subir a API de teste
  com `NO_RATE_LIMITS=true` (recusado em produção). Para testar os próprios limites, mande um IP diferente por
  "cliente" no `X-Forwarded-For` (a API confia nele vindo de 127.0.0.1).
- Remarcação (`appointments.rescheduled_from`) não conta na cota: toda contagem de `source = 'ONLINE'` precisa do
  `rescheduled_from IS NULL`.
- Profissional: horários próprios e folgas viram "ocupado" em `staffUnavailability` (o `computeSlots` não muda).
  Permissões da equipe (`permissions.go`): `requireClientExport` e `checkOwnSchedule`, sempre na API.
- Ligar o **Auto Save** do VS Code: várias vezes a mudança não estava salva.
- Pendências de segurança e desempenho estão no TODO.
- Python no Windows grava CRLF em modo texto: abrir sempre com `newline=''`. Os `.go` são LF (o `gofmt -l` acusa).
- `messages/*.json` têm CRLF e indentação de 2: editar via Python `json` (indent=2, `ensure_ascii=False`) e manter o CRLF,
  senão o arquivo inteiro aparece como alterado.
- `decodeJSON` recusa campos desconhecidos: objeto vindo do navegador (ex.: `PushSubscription.toJSON()` manda
  `expirationTime`) precisa de todos os campos na struct, senão 400 `invalid_body`.
- Ícones: usar os arquivos `src/app/icon.svg` e `src/app/apple-icon.png`. Pôr `icons` no `metadata` do layout
  substitui esses arquivos (o favicon sumiu assim).
- `tsc --noEmit` reclamando de `.next/dev/types/...` (TS6053) é resto de um `next dev` antigo: ignorar.
- Next 16: `notFound()` dentro de uma página gera HTML de erro sem CSS; rewrite no `proxy.ts` quebra com
  `next start -H 127.0.0.1`. Para rotas escondidas, use header no `proxy.ts` + rewrite com `has` no `next.config.ts`.

## Teste de ponta a ponta (sem mexer no `go run` do usuário)

- Segunda API: `HTTP_ADDR=127.0.0.1:8091 EMBEDDED_PG_PORT=5444 EMBEDDED_PG_DIR=tmp/<pasta>` (copiar `.data/cache`
  antes, para não baixar o Postgres de novo). Arquivos de teste em `bizly-api/tmp/`, apagar no fim.
- Front: `API_URL=http://127.0.0.1:8091 npx next build` (o destino do `/api` é fixado no build) e
  `API_URL=http://127.0.0.1:8091 npx next start -p 3001` (o `proxy.ts` lê o `API_URL` na hora: sem ele, o `/admin`
  pergunta à API da 8080 e dá 404). O admin é `/admin`, não `/admin-area`.
- Prints: Playwright do Python com `channel="msedge"` (não baixa navegador). No Edge headless puro, larguras abaixo de
  500 px saem cortadas; no Playwright 390 px funciona.
- Testes de ponta a ponta no repositório: `bizly-api/e2e/` (Python só com a biblioteca padrão). Como subir a API
  de teste e o que cada script confere: `bizly-api/e2e/README.md`. `python e2e/run_all.py` roda todos; rode depois de
  mexer em consulta, rota, dinheiro, agenda pública ou permissão.
  Pegadinhas: o 2FA do admin trava após 5 tentativas em 15 min (em memória: reinicie a API) e o mesmo código não vale
  duas vezes (o script espera a próxima janela de 30 s); a cota online conta pela data de **criação** do agendamento.
- Agenda pública: "dias com horário" e "horários de um dia" usam o mesmo `availabilityRange` (`availability.go`), que
  lê o período inteiro de uma vez; não volte a consultar dia a dia (eram 640 ms com 15 pessoas, agora 22 ms).
  `lockCompany` é só para escrita: nas leituras ela enfileiraria todo visitante.
- No fim, derrubar 3001/8091/5444 e apagar `tmp/`. 3000/8080/5433 são do dono: se estiverem no caminho, avisar e derrubar. Matar a API com
  `taskkill /F` deixa o Postgres dela vivo na 5444: derrubar também.
- Push: o Edge aberto pelo Playwright recusa inscrição ("permission denied"). Abrir o Edge à mão com
  `--headless=new --remote-debugging-port=9333 --user-data-dir=<scratch>` e usar `connect_over_cdp`; aí a inscrição é
  real (`notify.windows.com`) e o push chega. A permissão dada pelo Playwright some ao desconectar.
