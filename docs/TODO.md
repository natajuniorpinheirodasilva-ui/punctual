# TODO

Foco do produto: barbearias e salões com poucos funcionários (às vezes só o dono).
Quem usa: dono e equipe no painel; clientes pela página de agendamento.

## Prioridade

- [x] **Paginação nas listas.** Feita nos clients. As próximas listas (appointments, expenses, incomes)
  já nascem paginadas, usando `parsePagination`, `searchPattern` e `pageResponse[T]`.
- [ ] **Planos e assinatura** (ver seção "Planos"). Estrutura, preços em BRL e landing prontos; falta o pagamento.
- [x] **Idiomas** (ver seção "Idiomas"). Estrutura pronta; páginas restantes são traduzidas quando forem portadas.

## Antes de colocar clientes reais

- [ ] **Testar uma restauração de backup** no VPS (`pg_restore`, README do deploy): a auditoria não conseguiu
  (o Postgres embutido não traz `pg_dump`).
- [ ] Rodar `bizly-api/e2e/run_all.py` antes de cada deploy (README em `bizly-api/e2e/`).
- [ ] **Atualizar o `next`** antes do deploy: o `npm audit` aponta uma falha crítica nele (e outras em dependências
  de desenvolvimento). Nenhuma veio do `qrcode`.
- [ ] Sem teste automático ainda: cartão fidelidade (visitas e resgate), clientes sumidos, cancelar série,
  exclusão de cliente (anonimização), limite diário de PDF, e o frontend inteiro (só tsc/eslint).
- [ ] Sugestões da auditoria (código): dividir `app/book/[slug]/page.tsx` (889 linhas) e `dashboard/plans/page.tsx`
  (828); helper único para "meia-noite de hoje no fuso da empresa" (repetido em ~6 lugares).

- [x] **Invalidar tokens no logout e na troca de senha.** Tabela `sessions` (migration 00009), id da sessão no
  `jti` do token, conferido no `requireAuth`. Logout encerra este aparelho; troca de senha e "Sair de todos os outros
  aparelhos" encerram os outros.
- [x] **Cookie `HttpOnly` criado pela API** (`bizly_session`, SameSite=Lax, Secure em produção). O frontend chega
  na API pelo próprio domínio (rewrite `/api/*` do Next).
- [x] **Parâmetros do argon2id** da OWASP (19 MiB, 2 iterações): login em ~27 ms e 19 MB (antes 14 ms e 64 MB).
  Hashes antigos são refeitos no próximo login.
- [x] **Limite de tentativas:** login 10 por e-mail e 30 por IP a cada 15 min; cadastro 10 por IP por hora (429).
  Em memória: com mais de uma instância da API, passar para o banco ou Redis.
- [x] Deploy grátis na Oracle (`deploy/oracle/`), com o Caddy sobrescrevendo o `X-Forwarded-For`.
- [ ] Conferir na VPS se o IP gravado em `sessions` é o do visitante.
- [ ] Testar o aviso (push, já ligado na VPS) num celular
  Android e num iPhone com o app instalado.
- [ ] Apagar a hospedagem antiga nos painéis (Render, Netlify/Vercel e Neon): só tinha testes do dono, nada a migrar.
- [ ] **Antes do primeiro cliente de verdade:** backup fora da máquina (adiado em 14/12; hoje só local, 14 dias). Guardar a
  senha `/etc/bizly/backup.pass` fora do servidor, criar o bucket, o `/etc/bizly/backup.env` e testar uma restauração.
- [ ] Janelas de confirmação simples (excluir, remover) ainda não fecham com Esc nem prendem o foco (`useDialogA11y`).
- [ ] Marcar horário clicando na grade só funciona com mouse; pelo teclado, usar "Novo agendamento".
- [ ] **Outros deploys: o proxy na frente do Next (Caddy/nginx/CDN) tem que sobrescrever `X-Forwarded-For`** com o IP real.
  O Next só preenche esse cabeçalho quando ele não vem, e a API confia na última entrada vinda do Next local; sem isso
  o cliente forja o IP e escapa dos limites por IP (o limite por e-mail continua valendo). Se o Next e a API ficarem
  em máquinas diferentes, use o segredo compartilhado (`PROXY_SECRET`).
- [x] **Recuperação de senha sem e-mail** (03/12): o admin gera em `/admin` um link de uso único (24 h) e manda por
  WhatsApp; `/passwordreset` leva ao suporte. Automático por e-mail só quando houver SMTP (ex.: Resend).
- [x] **Termos de uso e Política de privacidade** (02/12). Texto não revisado por advogado; configurar `SUPPORT_CONTACT`.
- [x] **Contato de suporte** (03/12): WhatsApp no rodapé, na janela de sugestões e na página de senha.
- [ ] Pôr `NEXT_PUBLIC_SUPPORT_EMAIL` (e-mail de suporte) no deploy; `NEXT_PUBLIC_SUPPORT_WHATSAPP` vira só reserva. Sem nenhum, o botão some.
- [ ] **Visual do painel** no mesmo estilo da landing (fonte dos títulos, cor de tinta).

- [x] **Área de administrador** (`/admin`, 02/12): 2FA obrigatório, e-mails só no servidor, auditoria.
  Configurar `ADMIN_EMAILS` e `ADMIN_TOTP_SECRET` no Render (`go run ./cmd/admin-totp`).

## Planos

- [x] Planos Solo (1 profissional), Team (até 10) e Business (ilimitado) na migration `00002_plans.sql`.
- [x] Preços por moeda na tabela `plan_prices` (base + profissionais incluídos + valor por profissional extra).
- [x] Register cria a assinatura em teste grátis (30 dias desde 09/12).
- [x] Acesso por status: `ACTIVE` e teste em andamento = tudo; `PAST_DUE` = tudo por mais 7 dias após o fim do período;
  teste vencido e `CANCELED` = só leitura. Escritas bloqueadas respondem **402**. Aplicado nas rotas de escrita dos clients.
- [x] `GET /api/v1/plans?currency=BRL` (público) e `GET /api/v1/subscription`. Aviso de teste/só leitura no painel.
- [x] **Preços em BRL** (migration 00010): Solo R$ 59,90, Equipe R$ 119,90, Negócio R$ 199,90, fixos por plano.
- [ ] Preços em USD/EUR: só depois de abrir conta para receber em moeda estrangeira.
- [ ] Toda rota de escrita nova usa `s.requireAuth(s.requireWriteAccess(...))`.
- [ ] Recursos do plano (`features`: `staff_reports`, `multi_location`) conferidos quando esses recursos existirem.
- [ ] Página de escolher plano e trocar de plano; link no aviso do painel.
- [x] Landing nova com os planos reais (lê `GET /api/v1/plans?currency=BRL`).
- [x] Teste de 14 dias e cota de 50 no link (04/12). Teste passou para 30 dias em 09/12.
- [ ] **Integração com o Asaas (próximo, feita em casa).** O que já existe: `subscriptions` tem `status`
  (TRIALING/ACTIVE/PAST_DUE/CANCELED), `current_period_end`, `provider`, `provider_customer_id`,
  `provider_subscription_id` e não tem RLS (o webhook lê antes de saber a empresa); `accessFor` já dá 7 dias de
  carência no PAST_DUE e deixa só leitura depois. Plano:
  - conta no Asaas (CPF) e chave do **sandbox** primeiro; chave e token do webhook só no ambiente (`ASAAS_API_KEY`,
    `ASAAS_WEBHOOK_TOKEN`), nunca no git;
  - assinar: o dono escolhe o plano, informa CPF/CNPJ (o Asaas exige) → cria cliente + assinatura mensal no Asaas
    (Pix, boleto ou cartão pela página de pagamento deles; o cartão nunca passa pelo Punctual);
  - webhook `POST /api/v1/webhooks/asaas`: confere o token no cabeçalho, ignora eventos repetidos (guardar o id do
    evento), e atualiza status e `current_period_end` (pago → ACTIVE, vencido → PAST_DUE, cancelado → CANCELED);
  - trocar de plano e cancelar pelo painel (aba Plano); cobrança dos agendamentos extras do link (R$ 0,15) entra no
    mês seguinte;
  - testes: webhook com token errado, evento repetido, empresa de outro dono (isolamento), fluxo inteiro no sandbox;
  - depois de no ar: nova versão beta (tag).

## Idiomas

- [x] `next-intl` com inglês e pt-BR, sem idioma na URL (cookie `NEXT_LOCALE`, depois o idioma do navegador).
- [x] A API devolve `{"code", "detail"}`; erros centralizados em `errors.go`; o frontend traduz pelo código (`useApiError`).
- [x] Idioma salvo por usuário (`users.locale`), enviado no register, devolvido no login e no `/me`, trocado com `PATCH /api/v1/auth/me`.
- [x] Traduzidos: cabeçalho, menu lateral, aviso de assinatura, rodapé, login, cadastro, recuperação de senha e clientes.
- [ ] Traduzir a landing page (o painel inteiro já está traduzido).
- [ ] Datas e moedas pelo idioma: clientes usa `toLocaleDateString(locale)`; repetir nas próximas páginas
  (dinheiro com `Intl.NumberFormat(locale, { style: "currency", currency })`, moeda da empresa).
- [ ] Novos idiomas (alemão, francês): arquivo em `messages/`, `locales` em `src/i18n/config.ts`,
  `supportedLocales` em `locale.go` e o `CHECK` de `users.locale` (migration nova).

## Clients

- [x] `GET /api/v1/clients/export/pdf` (dono/admin, com a busca da tela)
- [ ] PDF com nomes em chinês/japonês: a fonte Go não tem esses caracteres (embutir uma fonte CJK se precisar).
- [ ] Exportar também em CSV/Excel (para o contador), se pedirem. CSV custa bem menos memória que PDF.
- [ ] Revisar os limites de exportação por plano e a fila (2 simultâneos) quando houver servidor de produção.
- [ ] Cota diária de PDFs está em memória (zera ao reiniciar, vale por instância): mover para o banco ou Redis
  quando houver mais de uma instância da API.
- [ ] Relatório muito grande: gerar em segundo plano e avisar quando estiver pronto, em vez de esperar na hora.

## Services

- [x] CRUD na API e página própria no frontend (`/dashboard/services`, traduzida). Serviço usado em agendamentos é **desativado**, não apagado,
  e pode ser reativado. Duração de 5 a **480** minutos. Só OWNER/ADMIN alteram.
- [ ] O banco aceita duração até 720 (`CHECK` da `00001`); a API limita a 480. Alinhar numa migration se a regra mudar.

## Agendamento online

- [x] Link público `/book/{slug}`, configurações, horários livres, proteção por IP e campo-armadilha.
- [x] Endereço próprio do link (escolher o slug).
- [x] QR code do link para imprimir (10/12, botão na aba Agendamento online, gerado no navegador).
- [x] Selo "Marcado pelo link" na agenda.
- [x] Horário e folga por profissional.
- [x] Serviços que não aparecem no link (10/12, `services.online`; a equipe ainda marca pelo painel).
- [x] Cliente cancela/remarca pelo próprio link (`/a/{token}`, assinado; vale até a hora do atendimento).
- [x] Lembretes de amanhã no painel: um toque abre o WhatsApp com a mensagem e o link do cliente.
- [ ] Lembrete automático (sem tocar): só com a API oficial do WhatsApp (Meta), que tem custo por conversa.
- [x] Aviso ao dono/profissional quando o cliente marca, cancela ou remarca (sino + push).

## Agenda

- [x] Histórico de atendimentos ao editar o cliente.
- [x] Seletor de clientes da agenda busca na API ao digitar (10/12); antes só achava os 100 mais recentes.
- [ ] Calendário com uma coluna por profissional (hoje há o filtro por profissional).
- [x] Configuração do dono: o profissional altera ou não atendimentos dos colegas (permissão, regra na API).
- [x] Corrigir os 2 erros antigos de `eslint` em `settings/`.

## Equipe

- [x] Convidar profissionais por link (ADMIN e STAFF), listar, mudar cargo, remover (desativa), revogar convite.
- [x] Aplicar o `max_staff` do plano ao convidar e ao aceitar.
- [x] Acesso revogado na hora ao remover; cargo novo vale na hora (`requireAuth` lê do banco).
- [x] STAFF não vê equipe, relatórios nem faturamento (no frontend; a API barra equipe).
- [x] Rotas de financeiro com `requireManager`; o painel não manda valores para o STAFF.
- [ ] O que o STAFF vê na agenda: só a própria ou a de todos (hoje: a de todos).
- [ ] Convite por email (hoje é por link), quando houver um serviço de envio.
- [ ] Uma pessoa em mais de uma barbearia (hoje uma conta = uma barbearia).
- [ ] Reativar um membro removido (hoje precisa de um email novo).

## Portar do Python

Referência: `git show python-backend-final:bizly-backend/app/api/<arquivo>.py`

- [x] Services (`/services`)
- [x] Appointments (`/appointments`), com profissional e conflito no banco
- [x] PDF da agenda (`/appointments/export/pdf`) e dos clientes
- [x] `PUT /settings/company` e as abas de configurações traduzidas
- [x] Conta e senha (`/settings/account`, `/settings/account/password`)
- [x] Settings (`/settings/company`, `/settings/hours`, `/settings/account`, `/settings/account/password`)
- [x] Expenses e incomes → uma rota só, `/transactions` (paginada, com filtro por tipo e período)
- [x] Dashboard (`/dashboard/stats`)
- [x] Analytics (`/analytics`)

## Financeiro

- [x] Lançamentos (entradas e despesas), painel com faturamento do dia e lucro do mês, página "Financeiro" com gráficos.
- [x] Comissão por profissional: percentual na Equipe (só o dono), relatório mensal no Financeiro, entra no lucro.
- [x] O barbeiro (STAFF) ver quanto ganhou de comissão no mês: página "Meus ganhos".
- [ ] Comissão por serviço (ex.: 50% no corte, 30% na química), se os barbeiros pedirem.
- [ ] Marcar comissão como paga / fechar o mês.
- [ ] Recurso `staff_reports` também nos gráficos por profissional (hoje só o relatório de comissões confere o plano).
- [ ] Entrada da categoria "Serviços" soma com os atendimentos concluídos: avisar na tela para não lançar duas vezes
  o mesmo atendimento, ou tirar essa categoria.
- [ ] Exportar o financeiro (PDF/CSV) para o contador.
- [x] Busca sem acento (10/12): `search_text()` (extensão `unaccent`) em clientes, exportação de clientes e lançamentos.

## Planos de clientes: próximos passos

- [ ] Cobrança automática da mensalidade (Asaas com subconta do negócio, Pix recorrente); hoje o dono marca à mão.
- [ ] Mostrar o plano na ficha do cliente e permitir assinar por lá.
- [ ] Avisar o dono dos planos em aberto (sino / "Seu dia").
- [ ] Ideia do dono (09/12): assinante cria uma conta de cliente para usar o plano (acaba com "quem sabe o telefone
      usa o plano"). Deixa o sistema mais complexo; pensar antes de fazer.
