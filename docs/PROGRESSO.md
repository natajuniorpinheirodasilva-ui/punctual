# Progresso

O que mudou desde a tag `before-claude` (30/11/2026), mais recente primeiro. Cada entrada diz o que mudou e como foi
verificado. Detalhes de implementação ficam no `git log` / `git show`; decisões pendentes, em [REVISAR.md](REVISAR.md);
o estado atual, em [CONTEXTO.md](CONTEXTO.md).

## 24/12/2026 — Cancelar a assinatura sem precisar escrever

Conferido: o dono cancela em Plano e uso > "Cancelar assinatura" > confirmar, sem contato nem oferta para ficar, e a cobrança
no Asaas é apagada na hora. Faltava dizer isso: a ajuda ganhou "Cancelar a assinatura", os termos dizem onde cancelar, a confirmação
mostra o direito ao reembolso em 7 dias com um botão "Pedir reembolso" (e-mail já escrito) e o aviso para admin diz "cancela".
Verificado: go vet, testes da API, tsc e eslint. A tela de confirmação não foi vista no navegador (pede assinatura paga no sandbox).

## 24/12/2026 — Configurações mais claras e "Melhorar plano" no topo

Todas as abas de Configurações seguem o mesmo padrão (como Linear e Stripe): o nome e o que a opção faz à esquerda, o controle à direita.
Interruptor salva na hora; campo de texto tem botão Salvar. Textos reescritos conferindo o código (saiu "duração padrão", que não
fazia nada, e o aviso falso de que extras entram na fatura). O dono no Grátis vê "Melhorar plano" no topo, que abre direto nos planos.
Verificado: tsc, eslint, chaves de texto conferidas nos dois idiomas, next build e prints de todas as abas em 1280 e 390 px, com o
botão levando a `?tab=plan#plans`.

## 20/12/2026 — Card do sinal por Pix mais claro

Descrição em linguagem simples (paga parte adiantado, o resto no atendimento; se faltar, o dono decide se devolve), exemplo fixo
no topo do card (corte de R$ 50, sinal de 30%) e "Valor do sinal" virou "Quanto cobrar adiantado". O exemplo tem X e o "Como funciona"
abre e fecha pela setinha; o navegador lembra o que o dono fechou.
Verificado: tsc, eslint, next build e prints do card (bloqueado e liberado) em 390 e 1280 px e fechar/reabrir com recarga, sem erro no console.

## 17/12/2026 — Página de agendamento confere WhatsApp e e-mail na hora

Número ou e-mail inválido aparece em vermelho embaixo do campo ao sair dele, e o "Continuar" não avança (antes só o servidor
recusava, no fim). Mesmas regras da API. Verificado: tsc, eslint e as regras testadas contra os casos da API; não visto na tela.

## 17/12/2026 — Aviso "seu teste acabou" com X

O aviso do fim do teste ganhou o botão de fechar (antes só sumia depois de uma semana); fechado, não volta naquele navegador.
Verificado: tsc e eslint.

## 17/12/2026 — Sinal por Pix (branch `feat/pix-deposit`)

Nos planos pagos, o negócio cadastra a própria chave Pix e pede um sinal (% ou valor fixo) a quem agenda pelo link. O cliente vê QR code e
copia e cola com o valor; a equipe toca em "Sinal recebido"; sem confirmação no prazo, o agendamento é cancelado, o horário volta e o sino
avisa. Passo a passo no painel, manual, preços, Privacidade e Termos atualizados. Verificado: go vet, testes Go (código Pix conferido com o
exemplo do Banco Central), 16 de 16 testes de ponta a ponta (novo `deposit.py`, 36 casos, inclusive a tarefa que vence o prazo), migration
desfeita e refeita, tsc, eslint, build; configuração, confirmação, link do cliente e agenda vistos em 390 e 1280 px. Não testado: pagar o
QR num banco de verdade.
Depois: chave CPF tirada (o Punctual não guarda CPF), chave aleatória em destaque com as outras em "Mais opções", a tela diz que o sinal
faz parte do preço e o cliente vê quanto falta pagar no local. Teste do sinal passou de novo; essas telas não foram vistas no navegador.

## 15/12/2026 — Plano Dupla (branch `feat/duo-plan`)

Novo plano para duas pessoas entre o Solo e o Equipe: R$ 69,90, 500 agendamentos pelo link e relatório de comissão. Cartões de preço em
3 + 2, tabela, plano no painel, manual, READMEs e `/llms.txt` atualizados. Verificado: go vet, testes (cobrança com banco incluída), 15 de 15
testes de ponta a ponta (casos novos do Dupla), migration desfeita e refeita, tsc, eslint, build; preços em 390, 820 e 1440 px e
assinatura no painel vistos no navegador. Não testado: cobrança do Dupla no Asaas de verdade.

## 15/12/2026 — Comissão por serviço e produto, só do Negócio (branch `feat/commission-rules`)

Na janela de comissão da Equipe, o dono cria exceções: um serviço ou produto paga outro percentual para aquele profissional, com a opção de
usar as mesmas na equipe toda. Relatório, previsto, "Meus ganhos", página de preços e manual atualizados.
Verificado: go vet, testes (cobrança incluída), 15 de 15 testes de ponta a ponta (novo `commission_rules.py`, 37 cenários), tsc, eslint,
build; janela em 390 e 1280 px, relatório e preços vistos no navegador. A lista em "Meus ganhos" não foi vista na tela.

## 15/12/2026 — Guias no painel e origem dos cadastros (branch `feat/signup-source`)

Quem está logado vai de `/` para o painel e nunca via as ferramentas. Agora há um link onde a dúvida aparece: calculadora na
comissão da Equipe, guia de plano mensal em Planos e guia do link em Agendamento online. Sem aba nova (o dono achou pouco uso). O `/admin` mostra de onde vem cada cadastro (`?ref=nome` no link ou o site anterior), sem cookie. "Agendamento por
Punctual" leva a `/agenda-gratis`.
Verificado: go vet, testes, 14 de 14 testes de ponta a ponta, tsc, eslint, build; no navegador, cadastro por `/precos?ref=instagram` escolhendo
o Equipe guardou a origem, e a tabela do `/admin` e os três links foram vistos na tela.

## 15/12/2026 — Quatro planos e fim do teste grátis (branch `feat/plan-tiers`)

Novo Equipe Plus (15 pessoas, R$ 159,90) e Negócio com até 50. Comanda, planos de clientes e endereço do link começam no Equipe. O
cadastro começa no Grátis, sem teste; quem escolhe um plano em `/precos` se cadastra e cai no pagamento dele. Quem desce de plano
mantém o que já tinha. Termos atualizados.
Verificado: go vet, testes (cobrança incluída), 14 de 14 testes de ponta a ponta, tsc, eslint, build, preços em 1280 e 390 px, e cadastro com e sem plano escolhido no navegador.

## 15/12/2026 — Ícone redondo (branch `fix/favicon-round`)

O Google mostra o ícone dentro de um círculo branco e o nosso, quadrado, parecia encaixotado. `icon.svg` e `favicon.ico` agora são
redondos; os ícones do app (PWA e Apple) seguem quadrados, como o celular pede. Verificado: prévia no formato do Google e em 16 px.

## 15/12/2026 — Deploy sem derrubar o site (branch `ci/no-downtime`)

O build gravava por cima da versão no ar: a página inicial e a API davam 500 por até 19 s a cada deploy. Agora monta em outra pasta e
troca só no fim; build com erro não mexe no site. Teste novo no GitHub (`deploy-test.yml`) roda o script de verdade com visitas
durante o build. Passou no GitHub em 15/12.

## 15/12/2026 — A VPS busca o deploy

O deploy por SSH falhou em 6 de 18 vezes porque algumas máquinas do GitHub não alcançam a porta 22. Agora a VPS consulta o GitHub a
cada 5 minutos e se atualiza, com até 3 tentativas. Verificado: lógica do script com comandos simulados, e na VPS: ela achou o commit, atualizou e agendou a próxima checagem.

## 15/12/2026 — SEO: calculadora, agenda grátis e guia de escolha (branch `seo`)

Três páginas novas: calculadora de comissão sem cadastro, "agenda online grátis" (o que o plano Grátis tem e não tem) e o guia de
como escolher um sistema. Instagram e Facebook no rodapé e nos dados da empresa. Plano e medição em [SEO.md](SEO.md). Verificado:
build, links internos, dados estruturados, 390 px claro e 1280 px escuro, tsc, eslint.

## 15/12/2026 — Ícone do site no Google

Faltava o `/favicon.ico` (dava 404; só havia SVG) e o resultado da busca saía sem ícone. Criado com 16, 32, 48 e 96 px a partir do
`icon.svg`; se o ícone mudar, gere de novo. Verificado: build e arquivo aberto no site local.

## 14/12/2026 — Site preparado para IAs e para o Bing

Novo `/llms.txt`: resumo do Punctual para assistentes de IA, com os preços vindos da API. Cada deploy agora avisa o Bing
(IndexNow) das páginas que mudaram, o que importa para o ChatGPT, que busca pelo Bing. Verificado: tsc, eslint, `/llms.txt` e a
chave abertos no site local, script testado contra o sitemap público sem enviar nada (manda tudo na 1ª vez, depois só o que mudou).

## 14/12/2026 — E-mail de contato: support.punctual@gmail.com

O contato enviado ao Google/Apple com cada aviso (padrão do `VAPID_SUBJECT`) deixou de ser o e-mail pessoal do dono. O e-mail que
aparece no site vem do `.env.production.local` da VPS e é trocado lá. Verificado: go vet e testes da configuração.

## 14/12/2026 — Atendimento concluído travado para profissional, prints novos, Google

Profissional comum não muda preço, reabre nem apaga atendimento concluído (só dono e gerente); a tela mostra o motivo no lugar dos
botões. Landing com três prints novos do painel (os antigos tinham o visual velho e clientes "Teste"). Ícone do Horim apagado. Site
verificado no Google Search Console, sitemap lido (17 páginas). Verificado: `run_all.py` 14/14, testes Go, tsc, eslint, e a tela do
barbeiro e a do dono no navegador.

## 14/12/2026 — Caça a brechas com testes de ponta a ponta

Corrigido: aceitando convites ao mesmo tempo, a empresa passava do limite de pessoas do plano; quem saía da equipe continuava
recebendo no celular os agendamentos com o nome dos clientes; cliente apagado ainda aparecia no financeiro (mensalidades) e no
sino; dois agendamentos no mesmo instante davam "erro interno" em vez de "horário ocupado"; texto inválido derrubava pedidos com
erro 500. Verificado: três scripts novos (`fuzz`, `races`, `staff_privacy`), `run_all.py` 14/14, testes com banco real (o dos avisos
falha sem a correção), go vet. Limites por IP conferidos depois (`--limits`). Não testado: pagamento real.

## 14/12/2026 — Cancelar assinatura à vista e rolagem da aba Conta

"Cancelar assinatura" fica no quadro do plano, ao lado de pagar (antes era um texto cinza no fim da página; o dono não achou). A
aba Conta não rola mais para um vazio embaixo. Verificado no navegador: nenhuma tela do painel com rolagem sobrando
(1746 px), abas Conta e Plano também em 390 px, assinar e cancelar contra o sandbox, tsc, eslint.

## 14/12/2026 — Pagamento ligado em produção

Conta do Asaas aprovada, chave e webhook na VPS, correções do dia publicadas. Verificado: log com `plan payments on` na API real,
webhook recusa sem token e aceita o aviso do Asaas (204), e o dono assinou no site e recebeu a cobrança por e-mail. Nenhum
pagamento de verdade feito ainda.

## 14/12/2026 — Reembolso depois de trocar de plano (branch `feat/asaas`)

Reembolsar quem já tinha trocado de plano não tirava o plano nem parava as cobranças. Agora, devolvido tudo o que foi pago pelo
período, o plano acaba e somem do Asaas a assinatura e a cobrança de subida em aberto; devolvida só uma parte, nada muda e fica
um aviso no log. Verificado: teste com banco real que falha sem a correção, casos de borda, go vet, e pelo dono na tela do
sandbox (assinar, subir de plano, estornar um e depois os dois pagamentos).

## 14/12/2026 — Trocar de plano mantém o cartão (branch `feat/asaas`)

Quem paga com cartão não precisa digitar de novo ao mudar de plano: a assinatura nova já nasce com ele. Cartão recusado não
impede a troca, só volta a ter fatura para pagar. Verificado no sandbox do Asaas (Solo, Negócio e Equipe com cartão de teste) e
em teste com banco real que falha sem a mudança; go vet, go test. Testes de ponta a ponta não rodados.

## 14/12/2026 — Deploy automático, desligado por enquanto

Todo push na `main` pode publicar sozinho depois dos testes. Só liga com a variável `AUTO_DEPLOY=true` no GitHub; o botão
continua valendo. Verificado: só a leitura do arquivo; ainda não rodou no GitHub.

## 14/12/2026 — Painel no estilo da landing (branch `frontend`)

Menu lateral azul-marinho com o item atual em branco, seleção em azul cheio (abas, períodos, dia/semana), hover azul em botões e
linhas, títulos e números na fonte da marca, cantos retos e o próximo atendimento em destaque. Textos e funções iguais. No celular:
botões de desfecho maiores no painel; no site, plano indicado vem primeiro, controles maiores e fotos mais baixas. Verificado com
uma barbearia fictícia em API descartável, no computador e em 390 px, claro e escuro; tsc, eslint, build.

## 14/12/2026 — Comparação e indicação de planos (branch `frontend`)

A indicação é o plano pago mais barato que dá conta da equipe e dos atendimentos do mês (`lib/plans.ts`, mesma regra no site e
no painel) e explica o motivo; a `/precos` passa a perguntar o volume e cada cartão diz por que não serve. Tabela refeita a partir do que a API libera: 15 linhas em 4 grupos, plano indicado destacado junto
com os cartões, cabeçalho fixo e leitura melhor no celular. Verificado: regras conferidas no código da API, tsc, eslint, build.

## 14/12/2026 — SEO (branch `frontend`)

Prévia com imagem em todas as páginas (faltava em preços, ramos, guias e agendamento), título e endereço oficial próprios no
cadastro e nos termos, termo de busca no título das landings, conteúdo próprio por ramo, três guias novos e a página `/guia`,
dados estruturados e sitemap com datas. Páginas públicas cerca de 35% a 50% mais leves: não levam mais os textos do painel.
Verificado no build de produção: 17 páginas do sitemap (título, descrição, canonical, imagem, links), textos, tsc, eslint.

## 14/12/2026 — Landing com o contraste da seção de preços (branch `frontend`)

Topo, cabeçalho, rodapé, "o que o seu cliente vê" e título dos guias em azul-marinho de caderno; prejuízo das faltas em cartão
vermelho; antes/depois e telas do dono em cartões de cor; passos do cliente trocam a tela do celular ao clicar; fotos levam às
páginas por ramo. `/precos` com dados estruturados das perguntas. Verificado: tsc, eslint, build. Tela não vista.

## 14/12/2026 — Preços com cara nova

Landing, páginas por ramo, `/precos` e Plano e uso: cartões com cadeiras que se preenchem conforme a equipe, plano indicado
em azul, preço por pessoa e Grátis como cartão próprio. O controle de equipe saiu da calculadora e fica junto dos planos. `/precos` ganhou tabela comparativa e perguntas
sobre pagamento, troca e cancelamento. Verificado: tsc, eslint, build. Tela não vista.

## 14/12/2026 — Aviso de fim do teste grátis

A faixa do teste fecha no X e volta 7 dias e 1 dia antes do fim. Nos mesmos dias o dono recebe um aviso no sino e, se ativou, no
celular, entre 9h e 20h do fuso do negócio; quem já pagou não recebe. Verificado: testes com banco real (uma vez cada, só o
dono), go vet, go test, tsc, eslint. Tela não vista.

## 14/12/2026 — Pagamento dos planos pelo Asaas

O dono assina, troca e cancela em Configurações → Plano e uso; paga na página do Asaas (Pix, boleto ou cartão). O plano
só começa quando a fatura é paga (a tela percebe sozinha), sem perder o resto do teste ou do mês pago; cancelado vale até o fim do período; mais de
7 dias de atraso encerra a assinatura. Plano maior: paga a diferença dos dias que faltam e muda na hora; menor: no fim do período. Termos e Privacidade citam o Asaas. Desligado enquanto não houver chave no ambiente.
Verificado: fluxo inteiro contra um Asaas falso com banco real (aviso falso e repetido, clique duplo, reembolso, isolamento
entre empresas), go vet, go test, tsc, eslint, build. No sandbox do Asaas, pela API: assinar, pagar
(simulado), trocar e cancelar. **Falta** pagar e reembolsar com cartão de teste e ver a tela.

## 14/12/2026 — API travava com vários agendamentos ao mesmo tempo

Achado pelo CI: a conferência da cota pedia uma segunda conexão ao banco dentro da transação; em máquina de 2 a 4 CPUs (a VPS),
4 acessos simultâneos à página de agendamento travavam a API inteira. Agora usa a mesma conexão, e a API abre até 20.
Verificado: teste com uma conexão só (trava no código antigo, passa no novo) e go test.

## 14/12/2026 — CI e deploy por botão

GitHub Actions: a cada push na `main` e em pull request rodam gofmt, vet, testes Go (com `-race` e Postgres de verdade), todos os
testes de ponta a ponta, eslint, tsc e build. O deploy é manual (Actions → Deploy): testa e leva exatamente o commit
testado para a VPS. `update.sh` agora falha se o site não voltar. Corrigido o teste de isolamento que falhava às sextas.

## 14/12/2026 — Limpeza da documentação

Saíram o relatório da auditoria pré-deploy, o roteiro de auditoria e o guia do deploy grátis; o que estava pendente neles foi
para o TODO. Saíram também `render.yaml` e `netlify.toml` (a versão antiga só tinha testes). Verificado: nenhum link
quebrado para os arquivos apagados.

## 14/12/2026 — Primeira instalação na VPS e identificação do fornecedor

Sistema instalado com o `setup.sh` na VPS da Hostinger (Ubuntu 24.04, 2 vCPU, 8 GB), domínio `punctual.com.br`, com
admin e notificações ligados. Rodapé, Termos e Privacidade mostram quem vende o Punctual, lido do ambiente do servidor;
a política cita a Hostinger. `setup.sh` grava o `SITE_URL` e o Caddy leva o `www` ao endereço principal.
Verificado: serviços ativos e site e API respondendo na VPS, tsc, eslint, build, go vet, go test.

## 11/12/2026 — Limpeza de contas grátis abandonadas

Conta no plano grátis sem login nem agendamento novo por 60 dias é marcada (aparece em vermelho no /admin, com
o telefone, para avisar o dono); 30 dias depois, se continuar parada, é apagada. Contas pagas e em teste nunca.
Política de privacidade atualizada. Verificado: teste Go com banco real (`BIZLY_TEST_DB_URL`), go vet, tsc,
eslint, e2e (mesmas falhas antigas de conexão no Windows).

## 11/12/2026 — Pendências da auditoria (lote 2)

Cadastro grava data e versão do aceite dos termos. CSP em todas as páginas. Janelas fecham com Esc e prendem o foco.
Exportação de clientes e agenda também em CSV. Login não devolve mais o token no corpo. Script de exclusão de conta
(`deploy/oracle/delete-account.sql`). Verificado: go vet, go test, tsc, eslint, build, CSP no Chrome sem bloqueios,
`pictures.py`, migração e script de exclusão num banco de teste.

## 11/12/2026 — Pendências médias e baixas da auditoria (lote 1)

Fotos: lado máximo 2048 px, no máximo 2 processamentos simultâneos (503 se ocupado) e limite de 600 leituras/min por IP
nas imagens públicas. CORS só fora de produção. "Marcar pago" repetido responde 409. `.env` ignorado na raiz.
Verificado: go vet e go test.

## 11/12/2026 — Auditoria pré-deploy e correções críticas

Auditoria completa em `AUDITORIA_PRE_DEPLOY.md` (nota 7/10). Corrigido: Next 16.5.1 (CVE crítica), `shadcn` fora das
dependências de produção, Go 1.27.5 (4 CVEs da biblioteca padrão), `setup.sh` funciona em VPS x86 e cria swap,
backup diário com cópia criptografada fora da VPS (opcional, via rclone). Verificado: `npm audit` e `govulncheck`
sem achados, tsc, eslint, `npm run build`, go vet, go test, `bash -n` nos scripts.

## 10/12/2026 — Ficha do cliente sem precisar editar

Tocar no nome do cliente (ou "Ver cliente" no menu) abre a ficha: WhatsApp e ligar, observações, cartão fidelidade
com aviso de prêmio liberado e o histórico inteiro ("Ver mais"). O editar ficou só com o formulário. Verificado com
tsc, eslint e print da ficha no celular.

## 10/12/2026 — Ajustes no celular

Financeiro: os quadros de valores ficam um embaixo do outro (o valor vazava). Clientes: no celular, telefone embaixo do
nome e o botão de ações sempre visível (antes ficava fora da tela, com e-mail cortado). Configurações: a aba aberta fica
visível na fileira de abas. Verificado varrendo todas as telas do painel e as públicas em 390 px no Chrome sem janela
(prints e checagem de elementos fora da tela), mais tsc e eslint.

## 10/12/2026 — Foto do negócio e foto de perfil

Dono e admin escolhem o logo em Configurações > Negócio; cada pessoa escolhe a própria foto em Conta. O logo aparece
na página de agendamento; a foto, no cabeçalho do painel e na escolha do profissional pelo link. A API recodifica toda
imagem (256 px, JPEG) e recusa SVG, arquivo forjado e imagem gigante. Verificado com go vet, go test (teste novo da
imagem), tsc, eslint e e2e (`pictures.py` novo, 29 checagens).

## 10/12/2026 — Central de ajuda (/docs) e README em inglês

Página pública `/docs` (pt e en) explicando cada tela para os usuários, com índice; link no rodapé do site e ícone de
ajuda no cabeçalho do painel. README da raiz agora em inglês, com a versão em `README.pt-BR.md`, plano Grátis, recursos
novos, LGPD, testes e próximos passos. Índice novo em `docs/README.md`. Verificado com tsc e eslint; rótulos citados
na ajuda conferidos com os textos das telas. Landing: voltaram 13 textos dos passos do cliente apagados por engano.

## 10/12/2026 — Busca de clientes, sem acento, QR code e serviços fora do link

A agenda acha qualquer cliente ao digitar (antes só os 100 mais recentes). Busca de clientes e lançamentos ignora
acento ("joao" acha "João"). Botão "Baixar QR code" do link de agendamento. Serviço pode ficar fora do link e
continuar marcável pelo painel. Campos de preço mostram o símbolo da moeda dentro do campo. Cliente fixo: escolhe "por quanto tempo" (meses) e vê a frase com quantos horários, dia e até quando. TODO movido para `docs/` e limpo. Verificado com go vet, go test, tsc, eslint e e2e
(`search_services.py` novo).

## 10/12/2026 — Contraste das cores (acessibilidade)

Cinza "subtle" mais escuro no tema claro; no escuro, botão azul mais escuro e links num azul mais claro (token novo
`text-link`). Todas as cores de texto passam do mínimo WCAG AA (4,5). **Verificado:** cálculo das razões, cores lidas
no navegador nos dois temas, prints do login, tsc e eslint.

## 10/12/2026 — Excluir cliente só para dono e admin

A API recusa a exclusão vinda de STAFF (403) e o item "Excluir" some do menu para ele (decisão do dono, vinda da
auditoria). **Verificado:** go vet, go test, tsc, eslint e `e2e/auth_session.py` (antes dava 204).

## 09/12/2026 — Auditoria, etapas 3 a 11

Corrigido: agendamentos online simultâneos furavam a cota mensal; comissão prevista ignorava atendimentos do plano;
API sem limite de tempo por conexão (corpo lento prendia a conexão para sempre); site sem cabeçalhos contra iframe
(clickjacking); porta de origem gravada atrás do Caddy (Marco Civil); "dias com horário" 29× mais rápido; 2 campos sem
rótulo. **Verificado:** go vet, go test, tsc, eslint e `bizly-api/e2e/run_all.py --perf` (10 suítes, todas passando).

## 09/12/2026 — Auditoria, etapa 2: login, sessão e permissões

Tudo resistiu (59 ataques): sessão morta depois de sair, de trocar a senha e da troca de senha pelo link; convite de
uso único; STAFF barrado nas rotas de dono/admin; membro removido cai na hora; equipe pausada no Grátis; admin com
2FA sem reuso de código e com log. Corrigido: trocar o e-mail da conta agora pede a senha atual. **Verificado:** go
vet, go test, tsc, eslint e `bizly-api/e2e/auth_session.py` (falha sem a correção; `--limits` testa os limites).

## 09/12/2026 — Auditoria, etapa 1: isolamento entre empresas

Nenhum vazamento: a empresa B tentou 68 ataques com ids e links da A (clientes, agenda, comanda, produtos, planos,
links públicos, equipe, PDFs) e nada da A apareceu nem mudou. Corrigido de passagem: o PDF de clientes dava erro 500
para todo mundo (consulta sem a coluna `notes`). **Verificado:** go vet, go test (teste novo que falha sem a
correção) e `bizly-api/e2e/rls_isolation.py` contra API de teste.

## 09/12/2026 — Auditoria legal (LGPD, Marco Civil, CDC)

Auditoria completa em [LEGAL.md](LEGAL.md). Feito: registros de acesso guardados 6 meses (login, agendamento e
cancelamento online, troca de senha), log sem tokens, aviso de privacidade na página de agendamento, excluir cliente
apaga nome e observações dos atendimentos, Privacidade e Termos atualizados (7 dias de arrependimento, menores).
Verificado com go vet, go test, tsc, eslint e e2e (todos os scripts, mais um novo para estes itens).

## 09/12/2026 — Dados do negócio só o que é usado

CNPJ/CPF, e-mail e site do negócio saíram da tela, da API e do banco (eram guardados sem uso; LGPD). Ficam nome,
telefone e endereço, que aparecem na página de agendamento. Verificado com go vet, go test, tsc, eslint e e2e da aba Negócio.

## 09/12/2026 — Atalhos de configuração na barra lateral

Dono/admin vê na barra lateral, acima de Configurações, atalhos para Horário de funcionamento, Agendamento online e
Fidelidade. Configurações > Conta ganhou o card "Termos e políticas" (para todos). A lista de pendências do painel
ganhou "Ver menos". Verificado com tsc e eslint.

## 09/12/2026 — Pendências do painel carregam o resto

Ao marcar todos os atendimentos sem desfecho que vieram na lista, o painel busca os que faltavam (antes sumiam até
recarregar a página). Verificado com tsc e eslint.

## 09/12/2026 — Segunda rodada do REVISAR

Mensalidade em aberto bloqueia o agendamento online do assinante (a página mostra o plano, só leitura). Plano Grátis com
equipe: só o dono continua, a equipe vê "acesso pausado" e o link agenda só com o dono. Lembretes: permissão para o
profissional ver os da equipe toda e mensagem editável. Botões rápidos do painel seguem a permissão "mexer na agenda
dos colegas". Pedido de avisos para após 3 recusas. Suporte por e-mail; política de cookies (/cookies); nome do
concorrente removido da landing. **Verificado:** go vet, go test, testes de ponta a ponta novos (mensalidade, Grátis
com funcionário bloqueado, lembretes) e todos os antigos (ajustados para marcar a mensalidade), tsc/eslint.

## 09/12/2026 — Respostas do REVISAR: prazo de cancelamento, vender sem estoque, atendimentos sem desfecho

Teste grátis de 30 dias (código, landing, termos). Cada negócio escolhe até quando o cliente cancela/remarca pelo
link (a página do cliente explica o prazo). Comanda: "Vender mesmo assim" quando o estoque registrado não dá (não mexe
no estoque). Painel: card "atendimentos passados sem desfecho" com Veio/Faltou. **Verificado:** go vet, go test (mais
casos dos sumidos), teste de ponta a ponta novo (séries quinzenal/4 semanas, datas ocupadas, sobreposição, virada de
mês, cancelar em série; sumidos com falta, esquecido, chamado há 15 dias, mesmo dia; prazo; venda sem estoque), os
antigos, tsc/eslint.

## 09/12/2026 — Comanda: cancelar não apaga, comanda fechada, exportação

Cancelar/falta mantém a comanda e só devolve o estoque (reabrir tira de novo). Atendimento concluído: só dono/admin
altera a comanda. O PDF de agendamentos tem a coluna Produtos e os totais somam serviço + produtos. **Verificado:** go
vet, go test, teste de ponta a ponta da comanda (estoque ao cancelar, reabrir, excluir ativo e cancelado, outra empresa
404), tsc/eslint.

## 09/12/2026 — "Cliente fixo" vira uma caixa de marcar

No novo agendamento, "Cliente fixo (repetir este horário)" é uma caixa desmarcada; ao marcar aparecem a frequência
(toda semana, a cada 2 ou 4) e quantas vezes. Saiu a opção "Só desta vez". **Verificado:** tsc, eslint.

## 08/12/2026 — Comanda com produtos

Nova tela Produtos (preço, estoque opcional, comissão em %). No atendimento, a Comanda lança produtos vendidos; o
total entra no caixa, no financeiro e na comissão de quem atendeu quando o atendimento é concluído. Tirar um item,
cancelar, marcar falta ou excluir o atendimento devolve o estoque. Plano pago; desliga na aba Recursos.
**Verificado:** go vet, go test, tsc, eslint; teste de ponta a ponta da API (45 checagens: estoque, último item
disputado, cancelar/excluir, caixa, comissão, outra empresa, profissional, recurso desligado, Grátis) e das telas
(produtos e comanda no computador e no celular).

## 08/12/2026 — Link de agendamento na barra lateral

O link de agendamento fica sempre à mão na barra lateral (também no menu do celular), com "Copiar" e "WhatsApp".
Desligado: dono/admin veem "Ativar agendamento online" (abre a aba Agendamento); o profissional não vê nada.
**Verificado:** go vet, tsc, eslint; teste de ponta a ponta (desligado/ligado sem recarregar, cópia, WhatsApp,
endereço novo, outra empresa não vê, profissional, celular).

## 08/12/2026 — Cliente fixo e aba Recursos

Ao marcar, "Cliente fixo": repetir toda semana (ou a cada 2 ou 4) por até 26 vezes; datas ocupadas ou fora do
expediente são puladas e avisadas. Nos detalhes, "Horário fixo" com "Cancelar este e os próximos". Nova aba Recursos
nas configurações liga/desliga clientes sumidos, cliente fixo e comanda. Grátis tem cliente fixo. **Verificado:** go
vet, go test, teste de ponta a ponta (série, data ocupada pulada, cancelar só os próximos, outra empresa 404, recurso
desligado recusa), tsc/eslint.

## 08/12/2026 — Cartão fidelidade

A cada N visitas (o dono escolhe, ex.: 10) o cliente ganha um prêmio. A contagem vem da agenda (1 por dia atendido,
sem cancelado/falta). O cliente vê as bolinhas na página de agendamento; o atendimento mostra "Prêmio liberado" com
"Usar prêmio" (zera o cartão); a lista de clientes mostra 7/10. Plano pago. **Verificado:** go test, teste de ponta a
ponta (contagem, mesmo dia conta 1, não usa antes da hora nem 2 vezes, página pública, outra empresa 404, Grátis 403).

## 08/12/2026 — Clientes sumidos

Card no painel com quem vinha sempre e passou do tempo de costume sem marcar (média entre visitas × 1,5, mínimo 21
dias), com "Chamar" que abre o WhatsApp com mensagem e link; quem foi chamado sai da lista por 14 dias. Grátis vê só
quantos são. **Verificado:** go test (regra), teste de ponta a ponta (sumido, recente, com horário marcado, só
cancelado, outra empresa, Grátis).

## 08/12/2026 — Plano Grátis

Quando o teste acaba (ou o plano pago vence), a conta cai no plano Grátis em vez de ficar só leitura: 1 profissional,
agenda, clientes e link (100/mês) com o rodapé do Punctual. Lembrete no WhatsApp, caixa e planos de clientes mostram um
aviso "disponível nos planos pagos". Tabela de preços, perguntas e termos atualizados. **Verificado:** go vet, go test,
teste de ponta a ponta (teste vencido vira Grátis, recursos pagos 403, básico funciona, sem convite, equipe no Grátis
fica só leitura), e2e de planos, tsc, eslint e build.

## 08/12/2026 — Agendamento online: contato primeiro e plano visível

A página de agendamento pede nome e contato na primeira etapa. Se a pessoa tem plano, aparece um aviso com o plano e
os usos que sobram, os serviços cobertos saem como "No seu plano" e o botão vira "Confirmar pelo plano"; a confirmação
final também mostra o plano. Pelo link pessoal, a etapa de contato some ("Agendando para Gabriel") e o horário sai
no nome do assinante. **Verificado:** go vet, go test, testes de ponta a ponta (consulta do plano por telefone,
outro nome, link pessoal com "só pelo link", usos depois de agendar), tsc, eslint e build.

## 08/12/2026 — Opções do plano de cliente

Cada plano agora escolhe: cobrança semanal, quinzenal ou mensal (padrão), usos limitados ou ilimitados, máximo por
semana, comissão sobre o preço normal do serviço e se falta gasta uso (padrão: gasta). As opções extras ficam em
"Mais opções", já no padrão. **Verificado:** go vet, go test (período, semana, base da comissão), teste de ponta a
ponta (trava semanal, ilimitado, falta, comissão e recálculo, pagamento da semana), e2e antigos, tsc, eslint e build.

## 08/12/2026 — Link pessoal do assinante

Cada assinante tem um link de agendamento só dele. Tocar no nome do assinante abre uma janela com tudo por extenso
(uso do mês, "ele já pagou", link com "Enviar no WhatsApp"/"Copiar"/"Trocar", encerrar plano). Opção "plano no
agendamento online só pelo link pessoal", desligada por padrão. **Verificado:** go test (assinatura do link),
teste de ponta a ponta (opção ligada e desligada, link antigo, link forjado, outra empresa), tsc, eslint e build.

## 08/12/2026 — Planos de clientes (mensalidade)

Nova tela "Planos" no painel: o dono cria planos (ex.: R$ 120/mês, até 4 cortes, quais serviços), põe clientes neles
e marca o mês como pago (vira entrada no financeiro). Agendamento coberto pelo plano sai "Pelo plano" (R$ 0) no painel
e no link. Cobrança automática fica para depois. **Verificado:** go vet, go test (regra do mês do plano), tsc, eslint,
build e teste de ponta a ponta na API (limite, cancelamento, edição, pagamento, link público e isolamento entre empresas).

## 08/12/2026 — Cadastro pede a senha duas vezes

Campo "Confirme a senha" no cadastro; se não bater, avisa antes de enviar. **Verificado:** tsc e eslint.

## 08/12/2026 — Topo do site enxuto

No computador o topo tem "Para quem" e "Guias" com menu suspenso, mais recursos, planos e perguntas; no celular
tudo isso (e entrar e tema) fica num menu ☰. **Verificado:** tsc, eslint e build.

## 07/12/2026 — Landing: celular vê print de celular

Na seção "E o que você vê", o celular mostra a tela do app no celular (moldura) em vez das prints de computador;
do tablet para cima continua igual (agenda + financeiro, com o celular sobreposto no desktop).
**Verificado:** tsc, eslint; prints da seção em 390px e 1280px.

## 07/12/2026 — Marca nova: Punctual

"Horim" virou "Punctual" (horim.app é um concorrente igual): textos, logo (nome + ponto final vermelho), ícones,
prévia de link e prints da landing refeitas. **Verificado:** go vet, tsc, eslint, build e prints conferidas uma a uma.

## 07/12/2026 — Visual novo: a agenda de papel

Paleta caneta azul (#1C3FAA), margem vermelha só para falta/alerta, papel pautado; fontes Archivo condensada,
Public Sans e Caveat (só na agenda do hero). Hero virou uma página de agenda onde a falta é riscada e remarcada;
calculadora virou folha de conta; cantos retos. Painel herda cores e fontes. **Verificado:** tsc, eslint e build.

## 07/12/2026 — Site sai da Vercel para a Netlify

O repasse de `/api` para a API (segredo + IP real do visitante) passou do `vercel.json` para o `proxy.ts`, que
funciona em qualquer hospedagem; passo a passo com Netlify e domínio no `deploy/free`. **Verificado:** build e um
servidor falso conferindo IP (o falsificado é trocado pelo real), segredo, cookie e corpo do POST.

## 07/12/2026 — SEO: páginas por ramo, preços, guias e página de cada cliente

Páginas `/barbearia`, `/salao`, `/manicure`, `/estetica` (a landing com título e perguntas próprias), `/precos`, dois
guias, e a página de agendamento de cada negócio com título e dados de negócio local. Sua parte em
[MARKETING.md](MARKETING.md). **Verificado:** tsc, eslint, build e `curl` (títulos, canonical, JSON-LD, sitemap).

## 07/12/2026 — SEO básico

Google e outros robôs (sem idioma no pedido) recebem a página em português; título e descrição com as palavras de
busca; robots.txt, sitemap.xml, imagem de prévia, JSON-LD (produto com preços e FAQ) e `noindex` no painel e telas
privadas. **Verificado:** tsc, build e `curl` no servidor de produção (idioma, título, cabeçalhos, imagem).

## 07/12/2026 — Planos novos e recomendação na landing

Solo R$ 49,90 (1 pessoa), Equipe R$ 99,90 (até 5), Negócio R$ 179,90 (até 15), por migration. A calculadora pergunta
quantos profissionais e marca o plano "Recomendado para você"; a tabela mostra quantas faltas pagam cada plano no
preço escolhido. **Verificado:** go vet, go test (migrations), tsc, eslint.

## 07/12/2026 — Landing refeita para convencer

Nova ordem: hero com a dor das faltas e o lembrete do WhatsApp, calculadora de quanto as faltas custam ("o plano se
paga com N faltas"), antes/depois, telas reais do cliente e do dono (barbearia de demonstração), "sem letra miúda",
planos, perguntas e chamada final. Saíram a demo interativa e a vitrine de recursos. **Verificado:** tsc, eslint,
paridade de chaves pt-BR/en, next build.

## 07/12/2026 — Logo Horim (direção A)

Escolhida entre três propostas: "horim" em traço redondo com o pingo do "i" virando um relógio amarelo. O ícone (aba,
app instalável, Apple, notificações) é o relógio sozinho sobre petróleo; PNGs do app refeitos (o maskable com margem
segura, o badge em silhueta branca). **Verificado:** tsc, eslint; ícones conferidos em imagem.

## 07/12/2026 — Marca nova: Horim

"Bizly" já existe nos EUA (bizly.com, 2009, reservas de eventos): a marca pública virou **Horim**; o código segue
com o codinome bizly. Logo nova (horim em traço redondo, pingo do "i" amarelo) e ícone "h"; nome centralizado em
`BRAND` (front) e `brand.Name` (API); textos, título, app instalável, PDF, autenticador do admin e README.
**Verificado:** go vet/test, tsc, eslint (telas não vistas).

## 04/12/2026 — Teste grátis volta para 14 dias

Conta nova: 14 dias no plano Equipe com até 50 agendamentos pelo link (era 60 dias e 300 no beta); textos da
landing, termos e README ajustados. Contas em teste mantêm a data. **Verificado:** go vet/test, chaves iguais.

## 04/12/2026 — Serviços, folgas e equipe legíveis no celular; vão no painel

Painel: a primeira linha da grade tem a altura do "próximo atendimento" (os números não descem mais por causa da
lista do dia). Janela de horários do profissional em duas abas: "Horário" (botão salvar fixo embaixo, só ativo com mudança) e
"Folgas e férias" (salva ao adicionar/remover); campos de data encolhem no celular.
Equipe: botões de cada membro quebram linha e a lixeira fica à direita. Lista de serviços: no celular o nome tem a linha toda (até 2 linhas) e duração/preço vão para baixo. Folgas: datas
lado a lado com rótulo, motivo e botão na largura toda. **Verificado:** tsc, eslint (tela não vista).

## 03/12/2026 — Lembretes, cliente remarca/cancela pelo link, senha pelo suporte, histórico

Cada agendamento tem um link do cliente (`/a/...`) para remarcar ou cancelar até a hora; o dono recebe aviso no sino.
No "Seu dia", "Lembretes de amanhã": um toque abre o WhatsApp com a mensagem e esse link. Sem e-mail, o admin gera em
`/admin` um link de senha de uso único (24 h) para mandar por WhatsApp; botão de suporte no rodapé e na página de senha.
Histórico ao editar o cliente e selo "Marcado pelo link" na agenda. Remarcar não gasta a cota do link.
**Verificado:** go vet, testes, tsc, eslint, build; ponta a ponta numa instância isolada: lembretes (profissional vê só
os dele), link adulterado ou de outra empresa dá 404, remarcar/cancelar (tela e API), cota, link de senha (derruba
sessões, uso único) e as telas no celular.

## 03/12/2026 — Botão "Novo lançamento" saía do quadro em celular estreito

No Financeiro, filtros e botão ficavam presos na mesma linha; agora o botão desce quando não cabe.
**Verificado:** build; varredura de todas as telas do painel em 320, 340 e 360 px sem nada passando da borda
(conta nova, sem muitos dados).

## 03/12/2026 — App instalado pede para ativar os avisos

Instalar não liga os avisos (o navegador só pede permissão depois de um toque). Abrindo o Bizly pelo ícone com os
avisos desligados, sobe uma janela "Falta um passo: ative os avisos" com um botão; "Agora não" volta no dia seguinte.
**Verificado:** tsc, eslint, build; 8 cenários no Edge com push real (aba do navegador sem janela, qualquer tela do
painel, adiar um dia, um toque ativa e a janela some).

## 03/12/2026 — Convite para instalar o app no celular

No "Seu dia", a partir da segunda visita, um cartão só: no celular sem o app, "Instale o Bizly e saiba na hora quando
um cliente marcar" (Android instala direto; iPhone mostra os passos ali mesmo); depois, ou no computador, "Ativar
avisos". "Agora não" esconde por 7 dias; na segunda vez, de vez naquele aparelho.
**Verificado:** tsc, eslint, build; 11 cenários no Playwright (Android, iPhone simulado e computador: primeira visita
sem cartão, instalar vira cartão de avisos, adiar 7 dias, sumir de vez).

## 03/12/2026 — Notificações de agendamento e Bizly como app

Cliente marcou pelo link: aparece no sino do cabeçalho (para o profissional marcado, o dono e os admins; tocar abre
a agenda no dia) e chega como aviso no celular/computador onde a pessoa ativou (Configurações → Conta → "Este
aparelho", cartão no "Seu dia" ou rodapé do sino). O painel instala como app (Android/computador com botão
"Instalar"; iPhone com o passo a passo, que é exigência da Apple para o aviso). Migration 00019.
**Verificado:** go vet/test (endpoint de push aceito/recusado, texto do aviso); 29 checagens de API (outra empresa não
vê, profissional só os seus, sem login 401, endpoint interno recusado, inscrição morta apagada); push real no Edge
(`notify.windows.com`) atualizando o sino em 1,3 s sem recarregar; prints no celular claro/escuro e iPhone simulado.

## 03/12/2026 — Preparação do beta com barbeiros

Teste grátis de 60 dias (testes em andamento também ganharam, migration 00017) e cota de 300 agendamentos pelo link no
teste; textos atualizados. Botão "Sugestão ou problema" no cabeçalho do painel: a mensagem vai com a tela em que a
pessoa estava (migration 00018, até 20 por dia) e aparece no admin. "Primeiros passos" no "Seu dia" do dono/admin:
serviços, equipe (ou "Trabalho sozinho"), ligar o link e o primeiro atendimento; some quando tudo está feito ou ao
ocultar. Configurações abre direto numa aba com `?tab=`.
**Verificado:** go vet/test; numa instância isolada com admin e 2FA: teste de 60 dias, primeiros passos, validações da
sugestão (vazia, longa, sem login, caminho inválido), leitura no admin só com o código; no navegador: primeiros passos,
"Ligar o link" abrindo a aba certa, envio da sugestão e a lista no admin.

## 03/12/2026 — Painel inicial vira "Seu dia"

Saudação com a data; próximo atendimento em destaque (horário, "em X min" ou "atendendo agora", cliente, serviço,
anotações do cliente, WhatsApp do cliente e ligar, botão Confirmar/Concluir); atendimentos que passaram sem status, com Concluído/Faltou;
linha do tempo de hoje com a linha do "agora" e os horários livres; prévia de amanhã; os números de antes embaixo.
"Meus"/"Equipe" quando há atendimentos dos dois; abre nos meus. A API manda `today` e `now` no fuso da empresa.
**Verificado:** go vet/test, tsc, eslint, build; um dia montado numa instância isolada, visto no computador (dono,
claro, "Meus" e "Equipe", marcando Concluído) e no celular (escuro), e como profissional.

## 03/12/2026 — Logo nova

Só o nome, em letras minúsculas redondas de traço grosso desenhadas em SVG (o dono pediu "simples e marcante tipo a
Odoo"), em petróleo com o pingo do i amarelo; no escuro, letras claras. Ícone da aba: o "b" num quadrado petróleo.
Sai o traço amarelo. Antes foi recusado um símbolo "b de relógio" (genérico, sem cara de marca).
**Verificado:** tsc, eslint, build; prints da landing, login e 404 nos temas claro e escuro, e o ícone em 16/32/56 px.

## 03/12/2026 — Link antigo redireciona; aviso de horário do profissional no painel

Trocar o endereço do link: o antigo leva ao novo por 30 dias, com aviso no topo ("este link é antigo e para de
funcionar em X dias"), e ninguém mais pode pegar o antigo nesse tempo (migration 00016). No painel, marcar fora do
horário, intervalo ou folga do profissional mostra um aviso com "Agendar mesmo assim" (não bloqueia).
**Verificado:** go vet/test, tsc, eslint, build; 12 cenários de endereço (redireciona, outra empresa não pega,
cadeia A→B→C, retomar o antigo) e 9 de horário (fora, intervalo, folga, dia sem trabalho, confirmar) numa instância
isolada; aviso e formulário vistos no Playwright.

## 03/12/2026 — Aviso de responsabilidade no PDF; link desligado quebrava a página

Termos de uso e privacidade: arquivos exportados ficam sob responsabilidade do negócio, e o Bizly não responde por
vazamento ou mau uso a partir deles. A janela de exportar PDF avisa o mesmo. Com o link desligado, a página pública
caía com "invalid currency code" (a API mandava moeda vazia): a API manda a moeda e a página cai em BRL se vier vazia.
**Verificado:** go vet/test, tsc, eslint, build; numa instância de teste, página com link desligado sem erro no
console e a janela de PDF com o aviso (Playwright).

## 03/12/2026 — Respostas da revisão (segunda leva)

Horário próprio e folgas por profissional (Equipe → Horários): o link de agendamento só oferece o que a pessoa
trabalha, sem o intervalo de almoço e sem os dias de folga. Dono escolhe o endereço do link (`/book/navalha`).
Benchmark de contas de teste (ver REVISAR). Prints do README refeitos com a paleta atual.
**Verificado:** go vet/test (formato do endereço); 18 checagens de ponta a ponta (endereço inválido/tomado/antigo,
horário com intervalo, folga some do link e dos dias, outra empresa não lê); tsc, eslint, chaves iguais.

## 03/12/2026 — Respostas da revisão (primeira leva)

Conta nova vem com horário seg–sex 9–18 e sáb 9–13 e teste no plano Equipe; agendamento até 480 min; link desligado
mostra o negócio e "indisponível" em vez de 404; .ics na confirmação; cliente do link achado por telefone + primeiro
nome; sessão renova com o uso; cota de PDF vira à meia-noite da empresa; cota online única no teste; código 2FA do
admin não repete nem depois de reiniciar; aba Configurações → Equipe (profissional exporta clientes? mexe na agenda
dos colegas?), valendo na API; "previsto para hoje" separa o que já passou ("aguardando definição"); aviso na
entrada "Serviços".
**Verificado:** go vet/test (testes novos: cota no fuso, primeiro nome, duração); 27 checagens de ponta a ponta numa
instância isolada; tsc, eslint, chaves iguais. Telas não vistas.

## 03/12/2026 — Página pública de agendamento refeita

Passo a passo no estilo Booksy/Fresha: serviço → profissional (pulado se só um atende) → dia e horário (semana com
dias sem vaga riscados, horários por Manhã/Tarde/Noite) → dados (com "lembrar neste aparelho"). Resumo à direita no
computador e sob o título no celular; confirmação com Google Agenda e WhatsApp. API: `GET /public/booking/{slug}/days`
(dias com vaga) e `timeZone` na página. Em Configurações → Link, o "Tudo certo" some depois de salvar.
**Verificado:** go vet/test, tsc, eslint, build; fluxo inteiro no Playwright no celular (claro) e computador (escuro).

## 03/12/2026 — Link de agendamento só liga com o mínimo

Ligar exige horário, serviço ativo e alguém que atende (400 `booking.needs_*`); com o link ligado, não dá para tirar
o último de cada (409 `booking.keep_*`). A aba mostra o que falta, com atalhos.
**Verificado:** go vet/test, tsc, eslint, build; 11 cenários de ponta a ponta (ligar sem cada item, remover o último
com o link ligado e desligado).

## 02/12/2026 — Página 404 própria; /admin igual a qualquer URL inexistente

404 com a cara do Bizly (horário 04:04 vazio na agenda); um botão, que vai ao painel se logado. `/admin` só existe
para admins (cabeçalho do `proxy.ts` + rewrite com `has` no `next.config`); textos do admin fora das páginas públicas.
**Verificado:** 6 tipos de visitante × `/admin` e `/admin-area`; HTML do `/admin` idêntico ao de `/zzzzz`.

## 02/12/2026 — URL do banco colada com aspas ou espaços

A API limpa aspas/espaços em volta e explica o erro sem mostrar a URL. **Verificado:** teste unitário.

## 02/12/2026 — Área de administrador com 2FA

`/admin`: números das assinaturas, empresas, edição de plano/status com motivo e histórico. Exige login, e-mail em
`ADMIN_EMAILS` e código TOTP; quem não passa recebe 404. Tudo auditado em `admin_audit`.
**Verificado:** go test (TOTP com vetores da RFC); 28 checagens de ataque de ponta a ponta.

## 02/12/2026 — Arrastar para fechar janelas no celular

`useSheetDrag`: arrastar para baixo fecha como "Cancelar". **Verificado:** tsc, eslint; gesto não testado em celular.

## 02/12/2026 — Clientes: anotações, ativos/inativos, telefone repetido

Anotações aparecem nos detalhes do agendamento; filtro de status; telefone repetido pede confirmação (409
`client.phone_exists`). **Verificado:** 13 checagens de ponta a ponta.

## 02/12/2026 — Paginação nova e PDF em preto e cinza

Páginas numeradas no computador, Anterior/Próxima e seletor no celular. **Verificado:** tsc, eslint, go test.

## 02/12/2026 — Agenda refeita

Grade por dias ou por profissionais no computador, resumo da semana com ocupação, lista do dia com horários livres no
celular, atendimentos curtos visíveis, pílula de troca de dia, detalhes do agendamento reorganizados.
**Verificado:** build; prints com 32 atendimentos em 3 colunas e no celular.

## 02/12/2026 — Logo, termos de uso e privacidade

Marca "Bizly" com sublinhado e check; favicon. `/terms` e `/privacy` com texto em pt-BR e en (LGPD).
**Verificado:** build; prints claro e escuro.

## 01/12/2026 — Deploy: Neon + Render + Vercel, Oracle e túnel

Kits em `deploy/free/`, `deploy/oracle/` e `deploy/local-tunnel/`. A API cria o `bizly_app`, recusa subir com um
usuário que fura o RLS, aceita `PORT` e tem `/livez`; IP do visitante via `PROXY_SECRET`.
**Verificado:** go test; instância de teste; o deploy grátis foi ao ar em 02/12 (`/health` ok).

## 01/12/2026 — Landing, paleta, tema claro/escuro e README

Landing com fotos e demonstração, paleta petróleo/café, botão de tema sem piscar, vitrine de recursos, telas de conta
novas, preços em BRL (Solo 59,90, Equipe 119,90, Negócio 199,90), README para apresentar o projeto.
**Verificado:** build; prints claro, escuro e 500 px; cliques testados no Edge.

## 01/12/2026 — Segurança: sessões, cookie HttpOnly, limite de tentativas, argon2id

Sessões revogáveis (sair deste aparelho / dos outros), cookie `bizly_session` via rewrite `/api/*`, 429 por e-mail e
IP, argon2id da OWASP com rehash no login. **Verificado:** go test; 21 checagens direto na API e pelo Next.

## 01/12/2026 — Agendamento online, cota mensal e "pague pelo uso"

Link `/book/{slug}` para o cliente marcar sozinho, em todos os planos, com cota mensal (teste 50, Solo 200, Equipe
1.000, Negócio uso justo 5.000) e extra de 0,15 por agendamento nos planos pagos. Aba "Plano e uso" nas configurações.
**Verificado:** go test; 26 cenários do link e 19 de cota de ponta a ponta. Custo medido: ~3 ms por agendamento.

## 01/12/2026 — Configurações (negócio, conta, senha)

**Verificado:** 26 cenários de ponta a ponta.

## 01/12/2026 — PDFs de clientes e da agenda, com limites e fila

Período escolhido pelo usuário, limite por plano, teste grátis com os menores limites, cota diária, no máximo 2 PDFs
ao mesmo tempo. **Verificado:** benchmarks (~44 KB por linha); 32 + 12 cenários de ponta a ponta; PDFs abertos.

## 01/12/2026 — Comissões, "Meus ganhos" e quem está logado

Percentual por profissional gravado por trigger no banco; aba Comissões no Financeiro; o profissional vê só os
próprios ganhos; confirmação ao mexer no atendimento de um colega; nome, cargo e empresa no cabeçalho.
**Verificado:** 43 cenários de comissão de ponta a ponta.

## 01/12/2026 — Financeiro

Entradas e despesas, faturamento do dia e lucro do mês no painel, gráficos por mês. **Verificado:** 65 cenários.

## 30/11/2026 — Equipe, agenda, serviços, idiomas e planos

Convite por link e cargos; agenda com profissional e conflito barrado pelo banco; serviços; inglês e pt-BR; planos,
teste de 14 dias e só leitura quando vence (402). **Verificado:** go test e testes de ponta a ponta de cada um.

## 30/11/2026 — Tag `before-claude`

Commit `db110c5`, o último escrito à mão.
