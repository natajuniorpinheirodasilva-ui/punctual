# TODO

Foco do produto: barbearias e salões com poucos funcionários (às vezes só o dono).
Quem usa: dono e equipe no painel; clientes pela página de agendamento.

## Em casa (dono, anotado em 14/12)

1. [x] No PC de casa: `git fetch` e `git pull` na `frontend` (ela e a `main` estão iguais).
2. [x] Guardar `/etc/bizly/backup.pass` da VPS no gerenciador de senhas. Sem ela, um backup copiado para fora não abre.
3. [x] Cadastrar a chave SSH do PC de casa na VPS, para conseguir entrar de lá.
4. [ ] Ver o visual novo e anotar o que não gostar, no computador e no celular. Não conferidos: Serviços, Planos, Produtos e as
   janelas de cadastro.
5. [ ] Ler os três guias novos (comissão, plano mensal, link de agendamento) e corrigir o que não for verdade.
6. [x] Asaas, sandbox pela tela: pagar uma fatura com cartão de teste e reembolsar.
7. [x] Asaas, conta real: cadastrar uma chave Pix, ver as taxas e desligar os avisos pagos. Chave e token vão direto no
   `/etc/bizly/api.env`, nunca no chat nem no repositório.
8. [x] Criar o e-mail de suporte (a landing promete) e pôr em `NEXT_PUBLIC_SUPPORT_EMAIL`.

## PRIORIDADE: Asaas em produção até 13/01/2027

A `main` foi para deploy em 14/12 e a `/precos` já diz que aceita Pix, boleto e cartão, mas o pagamento está desligado. Quem se
cadastrar em 14/12 termina o teste de 30 dias em 13/01 e precisa conseguir pagar. Mire em terminar antes do Natal.

- [x] Confirmar que o deploy de 14/12 terminou bem (`punctual.com.br/guia` abre).
- [x] Claude: trocar de plano sem perder o cartão salvo (14/12).
- [x] Dono: itens 6 e 7 da lista acima.
- [x] Juntos: webhook de produção, chave e token no servidor (14/12). Os Termos no ar já tinham a data de 14/12.
- [ ] Acompanhar o **primeiro barbeiro que pagar**: pago no Asaas e plano ativo no `/admin`. O dono preferiu não pagar um teste
  (14/12), então pagamento e reembolso só foram vistos no sandbox.
- [x] `AUTO_DEPLOY=true` no GitHub (ligado em 14/12).

## Prioridade

- [x] Deploy novo instalado na VPS e chave `github-deploy` apagada dela (15/12). Conferir se os segredos `DEPLOY_*` saíram do GitHub.
- [ ] Desligar o login por senha no SSH da VPS, depois de confirmar a chave nos dois PCs.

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
- [ ] Sem teste automático ainda: clientes sumidos, cancelar série (só a permissão é testada), limite diário de PDF, e o frontend
  inteiro (só tsc/eslint).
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
- [x] `NEXT_PUBLIC_SUPPORT_EMAIL` na VPS = `support.punctual@gmail.com` (14/12); `NEXT_PUBLIC_SUPPORT_WHATSAPP` vira só reserva. Sem nenhum, o botão some.
- [x] Landing inteira no estilo da seção de preços (14/12, branch `frontend`); falta o dono ver e ajustar.
- [x] SEO do site: prévias, títulos, dados estruturados, conteúdo por ramo e guias (14/12, branch `frontend`).
- [x] **Google Search Console** (feito em 14/12; dono, depois do deploy): adicionar `punctual.com.br` como domínio (registro TXT no DNS), enviar
  `https://punctual.com.br/sitemap.xml` e pedir indexação da home, dos ramos e dos guias. Depois, o mesmo no Bing Webmaster.
- [ ] SEO contínuo: ver no Search Console o que as pessoas buscam e escrever um guia por mês; pedir link de parceiros e clientes.
- [x] **Visual do painel** no mesmo estilo da landing (14/12).
- [x] Com o Asaas ligado em produção: criar a variável `AUTO_DEPLOY=true` no GitHub (publica sozinho a cada merge na `main`).
- [ ] Refazer os prints do painel na landing (`public/landing/app-*.png`): ainda mostram o visual antigo.

- [x] **Área de administrador** (`/admin`, 02/12): 2FA obrigatório, e-mails só no servidor, auditoria.
  Configurar `ADMIN_EMAILS` e `ADMIN_TOTP_SECRET` no Render (`go run ./cmd/admin-totp`).

## Plano: ganhar equipes de 2 a 5 pessoas (15/12, só anotado, nada começado)

Origem: o dono perguntou a outras IAs por que elas recomendam concorrentes (Bellory, Genda, Gendo). Motivos que deram: lembrete manual, sem
sinal por Pix, salto de R$ 49,90 para R$ 99,90 para duas pessoas e imagem de sistema novo. **Os preços e recursos dos concorrentes não foram
conferidos**; olhar os sites deles antes de decidir preço.

Ordem proposta (do mais rápido ao mais demorado; o dono decide, inclusive onde entra o fechamento do mês):

1. [ ] **Plano Dupla** (2 pessoas, ideia de R$ 69,90). Só migration, textos e página de preços.
   - Decidir: recursos (os do Solo ou também comissão/comanda?) e cota do link. Preferir plano fixo a "+1 por R$ 24,90": a regra é
     nunca cobrar por pessoa extra.
   - Decidir: agendamentos pelo link sem limite em todos os pagos? A cota só conta o que vem pelo link, mas é lida como limite geral.
     Se ficar, deixar isso mais claro em `/precos` e no `/llms.txt`.
2. [ ] **Sinal por Pix** (valor fixo ou % do serviço). O dinheiro cai direto na conta do negócio, nunca na nossa.
   - Gateway: cada negócio conecta a própria conta. Candidato: Mercado Pago, se o OAuth confirmar que dispensa colar chave; comparar com Asaas.
   - Banco: `payment_accounts` (empresa, token cifrado), `appointment_deposits` (agendamento, valor, id no gateway, estado, vence em) e o
     prazo da reserva no agendamento. Tudo com RLS. A reserva já segura o horário pela trava `appointments_no_overlap`.
   - Fluxo: cria a reserva → QR e copia e cola → webhook confere o pagamento **consultando o gateway** → confirma. Uma tarefa solta o
     horário vencido. Webhook repetido não pode contar duas vezes.
   - Prazo: o Mercado Pago documenta mínimo de 30 min para o Pix, então 15 min só vale do nosso lado. Pagou depois do prazo: confirma se o
     horário ainda está livre; senão, devolve.
   - Decidir: regra de devolução quando o cliente cancela. Revisar Termos e Privacidade.
   - MVP: sinal igual para todos os serviços, liga/desliga em Agendamento online.
3. [ ] **Lembrete automático no WhatsApp** (24 h e 2 h antes). O que mais pesa para equipe, mas depende de aprovação da Meta: **abrir o
   cadastro já**, em paralelo aos itens 1 e 2, e conferir se exige CNPJ (o Asaas de hoje é CPF).
   - Recomendado: **API oficial da Meta**, com um número do Punctual e o nome do negócio na mensagem. Mensagem de utilidade: cerca de
     R$ 0,035 (fontes de fornecedores; confirmar na tabela da Meta). Dois lembretes em 1.000 agendamentos dão uns R$ 70 por mês: entra
     como cota por plano ou pacote, nunca ilimitado.
   - Evitar Evolution API/Z-API/Uazapi: usam o WhatsApp Web sem autorização, e quem corre o risco de perder o número é o cliente. Também
     exigem cuidar de conexão caindo.
   - Banco: `message_jobs` (empresa, agendamento, tipo, enviar em, estado, tentativas, id na Meta), único por agendamento + tipo.
     Uma tarefa na API pega os vencidos com `FOR UPDATE SKIP LOCKED`; remarcar ou cancelar refaz ou apaga os pendentes.
   - Webhook (assinatura conferida): entregue/falhou e botão "Confirmar" → status Confirmado; "Remarcar" → link `/a/{token}`.
   - Regras: não enviar de madrugada, respeitar o fuso da empresa, cliente pode pedir para parar, revisar a Privacidade.
   - MVP: só o de 24 h, com confirmar e remarcar. O lembrete manual continua no Solo e como reserva.
4. [ ] **Lista de espera.** MVP sem custo: o cliente entra na lista do dia/profissional e, quando abre vaga, a equipe recebe o aviso
   (sino/push) e chama com um toque. Aviso automático ao cliente só depois do item 3.
5. [ ] **Confiança:** depoimentos e números reais (com autorização) assim que houver clientes; nunca inventados. Rever textos que digam que
   o sistema é novo e cadastrar em diretórios de software (é de onde as IAs tiram recomendação).

## Planos

- [x] **Separar os planos (15/12):** quatro planos e cadastro no Grátis, sem teste (regras no CONTEXTO, "Planos").
  - Benchmark (`e2e/perf.py --staff N`, 2 anos de agenda, API com 2 núcleos num PC mais forte que a VPS): tela mais lenta em
    0,15 s com 15 pessoas, 0,33 s com 50 e 0,64 s com 100; 210 pessoas de 5 empresas clicando a cada segundo, sem erro. Cerca de
    1,5 MB por pessoa por ano. Telas do painel com 50 pessoas ainda não foram olhadas.
- [ ] 30 dias depois do deploy dos planos novos (fim do último teste): tirar o código do teste grátis (`trialnotice.go`, cota e PDF do teste, avisos no painel).
- [ ] **Recursos só do Negócio**, nesta ordem, mostrando na página de preços quando existirem: ~~comissão por serviço/produto~~ (feita 15/12);
  fechamento do mês (vales, pago, recibo); resultado por profissional; planilha para o contador.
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
- [x] Integração com o Asaas: assinar, trocar, cancelar, webhook (14/12).
- [ ] **Asaas, antes de ligar em produção:**
  - [x] sandbox pela API: assinar, pagar (simulado), trocar e cancelar (14/12);
  - [x] (14/12) sandbox pela tela: pagar uma fatura com cartão de teste e reembolsar (o pagamento simulado não aceita reembolso);
  - cadastrar uma chave Pix na conta do Asaas e conferir se o Pix aparece na fatura;
  - conferir no painel do Asaas as taxas por cobrança e por aviso (e-mail, SMS, WhatsApp) e desligar os pagos;
  - webhook de produção (`deploy/oracle/README.md`), chave e token em `/etc/bizly/api.env`;
  - trocar `termsVersion` (`auth.go`) e a data em `legal.updated` para o dia em que for ao ar.
- [ ] Cobrar os agendamentos extras do link (R$ 0,15): hoje são contados, mas não entram na fatura.
- [x] Cobrança automática no cartão: quem paga a primeira fatura com cartão fica com ele salvo no Asaas, que cobra os meses
  seguintes (sandbox, pela API, 14/12; a cobrança do 2º mês ainda não foi vista acontecendo).
- [x] Trocar de plano mantém o cartão salvo (14/12). Conferir de novo na conta real, no teste da assinatura de valor baixo: a
  documentação pede `remoteIp` junto com o cartão, e o sandbox aceitou sem.
- [ ] Com cartão salvo, mostrar "renova sozinho no cartão final 1234" em Plano e uso e esconder "Pagar agora".
- [ ] Pix Automático: só com conta CNPJ no Asaas (a de hoje é CPF). Com CNPJ e chave Pix, as assinaturas já oferecem sozinhas.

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
- [ ] Lembrete automático (sem tocar): ver "Plano: ganhar equipes de 2 a 5 pessoas", item 3.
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
- [x] (15/12) Comissão por serviço e produto (ex.: 50% no corte, 30% na química), no Negócio.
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
