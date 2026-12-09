# Para revisar

Decisões que o Claude tomou sem confirmação do dono do projeto. Quando uma for decidida, apague a linha
(se mudar algo, vira tarefa). Mais recentes no topo de cada grupo.

## Comanda (08/12)

- Produto vendido só conta no caixa/comissão quando o atendimento é **concluído** (igual ao serviço).
- Estoque: sem estoque suficiente, a venda é recusada (não deixa ficar negativo). Estoque é opcional por produto.
- Cancelar ou marcar falta apaga os itens da comanda e devolve o estoque; voltar o atendimento não traz os itens de volta.
- Comissão do produto: % por produto, para quem fez o atendimento (sem profissional, sem comissão). Vale o % e o
  preço do momento da venda.
- Qualquer pessoa que pode mexer no atendimento lança produtos; só dono/admin cadastram produtos. Produto não é
  excluído, só arquivado. Recurso pago (Grátis vê o aviso). Máximo de 50 itens por comanda.

## Link na barra lateral (08/12)

- Todos veem o link quando ligado (inclusive o profissional, para mandar aos clientes dele); com o link desligado,
  só dono/admin veem o atalho "Ativar agendamento online".

## Lembretes e link do cliente (03/12)

- O cliente cancela ou remarca pelo link até a hora do atendimento (sem antecedência mínima).
- Remarcar cancela o horário antigo e cria outro com o mesmo cliente; não conta na cota do link.
- O link do cliente não é guardado: é assinado com o `JWT_SECRET`. Trocar o `JWT_SECRET` invalida todos os links.
- Lembretes: lista de amanhã no "Seu dia"; o profissional vê só os dele, dono/admin veem todos. Atendimento sem
  telefone aparece como "Sem telefone".
- Texto do lembrete: "Oi, {nome}! Passando para lembrar do seu horário amanhã ({dia}) às {hora} na {empresa}:
  {serviço} com {profissional}. Se precisar remarcar ou cancelar: {link}".
- Link de senha: 24 h, uso único, gerar outro apaga o anterior; trocar a senha desconecta a pessoa de todos os aparelhos.
- `NO_RATE_LIMITS=true` desliga os limites só em teste local (a API não sobe com ele em produção).

## Notificações (03/12)

- Quem recebe: o profissional marcado + dono e admins (de todos os agendamentos). Profissional não vê os dos colegas.
- Só o que o **cliente** faz pelo link gera notificação (marcar, cancelar, remarcar); o que a equipe faz no painel, não.
- Sino guarda 90 dias e mostra os 30 últimos; abrir o sino marca tudo como lido.
- Sair da conta desliga o aviso naquele aparelho; até 10 aparelhos por pessoa.
- App aberto pelo ícone com avisos desligados: janela pedindo para ativar em qualquer tela do painel; "Agora não"
  volta depois de 1 dia, sem limite de vezes.
- Cartão de instalar/ativar avisos no "Seu dia": só a partir da segunda visita (conta uma por sessão do navegador),
  abaixo dos primeiros passos (no celular fica fora da primeira tela enquanto eles existem); "Agora não" adia 7 dias,
  na segunda vez some de vez naquele aparelho.
- Contato dos avisos (`VAPID_SUBJECT`) padrão `mailto:suporte@bizly.app`: trocar por um e-mail seu.

## Painel "Seu dia" (03/12)

- Botões rápidos (Confirmar, Concluir, Faltou) só nos próprios atendimentos; o dono e o admin veem em todos.
- Horário livre só aparece em "Meus" (igual à agenda); "Atividade recente" saiu do painel.

## Beta (03/12)

- Cota do link no teste subiu de 50 para 300 (no teste inteiro de 60 dias), para o beta não travar.
- Sugestões: até 20 por pessoa por dia; também funciona em conta só leitura.
- Primeiros passos: só dono/admin; "Trabalho sozinho" e "Ocultar" ficam guardados no aparelho.

- Teste voltou para 14 dias (04/12, pedido do dono) e a cota do link no teste de 300 para 50, como antes do beta.
  Contas que já estão em teste mantêm a data de fim que tinham.

## Deploy

- Conferir no Neon (tabela `sessions`) se o IP gravado é o do visitante, não o da Vercel/Render.
- Backups do kit da Oracle ficam na mesma máquina (só importa ao ir para uma VPS).

## Já decidido (não perguntar de novo)

- **Mantidos como estão:** cancelados contam na cota online; a página de agendamento avança sozinha; 55 no WhatsApp
  com moeda BRL; a agenda abre na própria; comissão em % por profissional e previsto com o % atual; limites de
  tentativa de login/cadastro; "Lembrar de mim" marcado; carência de 7 dias; prazos dos termos/privacidade; README com
  a conversa e os custos; idioma sem prefixo na URL (mudar ao vender fora); "Livre" do celular só com um profissional
  escolhido; entrada do financeiro começa em "Venda de produtos"; link desligado mostra contato do negócio; testes
  antigos ficam no Negócio até acabar; sessão renova 1x por dia; só o dono altera permissões; sem permissão, o
  profissional não cria nem move atendimento para colegas; cliente do link = telefone + primeiro nome; folga só de
  dia inteiro; aviso de responsabilidade do PDF até um advogado ler os termos; contato de suporte genérico nos termos;
  logo só com o nome (estilo Odoo), petróleo com o pingo do i amarelo.
- **Mudados em 03/12:** endereço antigo do link redireciona por 30 dias com aviso; o painel avisa (sem bloquear) ao
  marcar fora do horário do profissional.
- **Para o produto final:** uma conta = uma empresa e convite por link servem para o MVP, mas repensar. Render
  (Virginia) + Vercel Hobby até o primeiro pagante; aí muda para VPS no Brasil.
- **Benchmark (03/12):** conta de teste com 14 dias de uso real ocupa ~110 KB; 1.000 testes ≈ 110 MB. Sem apagar
  contas de teste por enquanto; rever se o banco passar da metade do plano.

## Landing nova (07/12)

- Calculadora começa em 30 atendimentos e 3 faltas por semana (faltas até 1/3 da semana), R$ 50; a linha "Se paga evitando" dos planos segue o preço da calculadora.
- Selo "suporte de gente" e "exporte quando quiser" na landing: confirmar que o canal de suporte estará pronto no lançamento.
- Print do "Seu dia" no computador não entrou (o lucro do mês da demonstração aparecia negativo).
- "Recomendado para você": o menor plano que cabe nos profissionais e atendimentos/mês da calculadora.
- Planos novos: quem já tem mais pessoas que o novo limite (Equipe > 5, Negócio > 15) mantém a equipe, só não
  adiciona ninguém. Teste continua no plano Equipe (agora até 5 pessoas).

## SEO (07/12)

- Pedido sem idioma (robôs de busca) recebe português; navegador em outro idioma que não pt/en continua em inglês.
- No deploy, definir `SITE_URL` com o domínio real (sem ela, usa o endereço da Vercel ou localhost).
- Imagem de prévia só em português.
- Guias só em português (o idioma da página é pt-BR mesmo com o site em inglês).
- Páginas por ramo: textos meus; menu do topo "Planos" agora leva a `/precos`.

## Netlify (07/12)

- O IP do visitante vem de `x-nf-client-connection-ip` (Netlify). Conferir no primeiro deploy com a consulta do
  passo 5 do `deploy/free/README.md`.
- Backup diário extra do Neon ainda não foi feito (o plano grátis guarda pouco histórico).
- Verificação de senhas da Netlify: `API_URL` (endereço público) e a pasta de cache do build ficam de fora;
  o resto continua sendo verificado.
- Selo "Powered by Netlify" (plano grátis) escondido por CSS (`#nl-badge-frame`); o caminho oficial é o plano
  Personal (~US$ 9/mês). Se a Netlify reclamar ou bloquear, rever.

## Visual novo (07/12)

- A foto do barbeiro saiu do hero (a agenda de papel ocupa o lugar). A imagem continua em `public/landing`.
- Horário agendado no painel, na página de agendamento e no link do cliente: era amarelo, agora é azul. Vermelho só para falta e alerta.
- Letra de mão: Caveat.
- Logo: "punctual" na fonte dos títulos + ponto vermelho; ícone "p." branco no azul (feito por mim, sem designer).
- App de 2 fatores do admin: a entrada antiga continua valendo, só o rótulo novo passa a ser "Punctual" se cadastrar de novo.
- Ainda é sua parte: registrar `punctual.com.br` e pedir a marca no INPI (classes 9 e 42) antes de divulgar.

## Planos de clientes (08/12)

- O período conta do dia em que começou (mensal: 10/03 a 09/04; semanal/quinzenal: blocos de 7/14 dias a partir do início).
- "Máximo por semana" usa a semana do calendário (segunda a domingo), não os 7 dias do período.
- Comissão no plano é gravada no momento do agendamento (se o dono ligar depois, os já marcados não mudam).
- Plano vencido (mês não pago) só aparece como "Em aberto" para o dono; não bloqueia o agendamento.
- Atendimento pelo plano vale R$ 0 no faturamento (a mensalidade entra quando é marcada como paga).
- Agendamento online pede o contato na primeira etapa (para todos, não só para quem tem plano) e já mostra o plano.
  Quem digitar o e-mail (ou telefone + primeiro nome) de um assinante descobre que ele tem plano; a consulta tem limite
  de 20 por IP a cada 10 min. Para evitar de vez, use "só pelo link pessoal".
- Pelo link pessoal a página não pede contato e mostra só o primeiro nome do assinante (nada de telefone/e-mail, caso
  o link vaze). Para agendar em outro nome, a pessoa usa o link comum.
- Os usos que sobram mostrados no início são do período de hoje; se o horário cair no período seguinte, a confirmação
  final é que vale.
- Pelo link comum, quem digita o e-mail (ou telefone + primeiro nome) de um assinante usa o plano dele: decidido por você
  (o barbeiro percebe quem chega). Para travar, existe a opção "só pelo link pessoal" na tela de Planos.
- Pelo link pessoal, o agendamento vai para o assinante mesmo que a pessoa digite outro nome ou telefone.
- Disponível em todos os planos do Punctual. Só dono e admin mexem; a equipe só vê "Pelo plano" na agenda.
- Remover um plano que já teve assinantes só tira de venda; quem assina continua até o dono encerrar.

## Plano Grátis (08/12)

- Grátis: 1 profissional, 100 agendamentos/mês pelo link, PDF de até 1 mês (5 por dia), rodapé "Agendamento por Punctual".
- Pagos: lembrete no WhatsApp, caixa (entradas/saídas), planos de clientes, página sem rodapé. O faturamento em Relatórios
  (calculado dos atendimentos) continua no Grátis.
- Equipe que sobrou do teste: conta fica só leitura (e o link para) até ficar com 1 pessoa ou assinar.
- Planos de clientes param de cobrir agendamentos no Grátis (os dados ficam guardados).
- Aviso "seu teste acabou" aparece no topo por 7 dias; o card de lembretes vira um convite fixo no painel do Grátis.
- Termos em inglês dizem "60-day free trial" e em português 14 dias: conferir qual vale.

## Modelo de negócio: contas para pensar (08/12)

Estimativas da conversa, não números medidos.

- Conversão do BiteMenu: 100 pagantes em 2.626 cadastros (3,8%), quase R$ 8 mil/mês (tíquete médio ~R$ 80).
- Aplicado aqui: ~4 pagantes a cada 100 cadastros (~R$ 300/mês). R$ 80 de infra = 30 a 50 cadastros;
  R$ 8 mil = ~2.600 cadastros; R$ 15 mil = ~190 pagantes, ~5 mil cadastros. O trabalho principal é trazer cadastros.
- Infra cresce em degraus, não por cliente: R$ 0–80 até centenas de contas; R$ 150–300 com milhares; ~R$ 300–500
  faturando ~R$ 15 mil (2–3% da receita). Quem pesa é a conta grátis (por isso os limites). Só cresce junto com a
  receita: taxa de pagamento (~2–5%) e, se um dia automatizar, WhatsApp por mensagem (vender como pacote).
- Lucro estimado faturando R$ 15 mil/mês:
  infra R$ 400; taxa de pagamento R$ 450; imposto Simples R$ 900–2.300 (6% com fator R/pró-labore ~28%, senão 15,5%);
  contador R$ 300–500; social media + designer R$ 1.500–3.000; tráfego pago R$ 2.000–4.000.
  Total R$ 5.500–10.500 → sobra ~R$ 4.500–9.500. MEI não serve (limite R$ 81 mil/ano, software não entra).
- Para decidir/medir:
  - Perguntar ao amigo do BiteMenu de onde vieram os cadastros e quanto ele gasta em anúncio por pagante.
  - Custo para trazer um pagante vs. quantos meses ele fica (cancelamento de 5%/mês = repor ~10 clientes/mês a R$ 15 mil).
  - Não contratar nada fixo antes de ter receita; começar com venda direta + rodapé do plano Grátis.
  - Falar com um contador antes de abrir o CNPJ.
  - Nos primeiros 20–30 usuários grátis: alguém pede lembrete ou caixa? Se ninguém, rever produto ou preço.

## Cliente fixo e Recursos (08/12)

- Cliente fixo é grátis (prende o dono no produto). Máximo de 26 repetições; não "renova" sozinho: quando acabar, marca de novo.
- Datas com conflito ou fora do expediente são puladas (não bloqueiam a série); o primeiro horário segue a regra normal.
- Editar um horário da série muda só ele. Cancelar em série só pega os marcados/confirmados dali pra frente.
- Aba Recursos: tudo vem ligado. O cartão fidelidade continua com o próprio liga/desliga na aba dele.

## Clientes sumidos e fidelidade (08/12)

- Sumido = passou 1,5× o intervalo de costume (7 a 90 dias; 30 com uma visita só), mínimo 21 dias, até 1 ano.
  Mais fiéis primeiro. Chamado sai por 14 dias. Só dono/admin veem. Grátis vê só a contagem (isca para assinar).
- Visita (sumidos e fidelidade) = agendamento passado que não foi cancelado nem falta, 1 por dia. Não exige marcar
  "concluído", porque muito barbeiro não marca.
- Fidelidade: um cartão por empresa (não por serviço). Qualquer pessoa da equipe pode "Usar prêmio". A visita do prêmio
  não conta para o próximo cartão. Ligar/desligar não apaga nada. Recurso pago.
- Página de agendamento mostra o cartão a quem digitar nome + telefone do cliente (mesma regra do plano).
