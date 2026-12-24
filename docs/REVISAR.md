# Para revisar

Decisões que o Claude tomou sem confirmação do dono do projeto. Quando uma for decidida, apague a linha
(se mudar algo, vira tarefa). Mais recentes no topo de cada grupo.

## Suas tarefas (não são decisões)

- Pedir a marca Punctual no INPI (classes 9 e 42) antes de divulgar.
- No deploy: `SITE_URL` com o domínio real.

## Novas (24/12) — configurações
- **Termos mudaram (24/12):** a seção "Cancelamento e exclusão" diz que o cancelamento é pelo painel, na hora e sem multa.
  `termsVersion` foi para 2026-12-24 (cadastros novos gravam essa versão).
- **Reembolso em 7 dias continua manual:** a confirmação do cancelamento mostra "Pedir reembolso", que abre um e-mail para o suporte.
  Cada pedido chega para você. Dá para automatizar (estornar pelo Asaas ao cancelar dentro dos 7 dias): está no TODO.
- **"Duração padrão" saiu da tela:** só servia para criar o serviço "Atendimento geral" quando não há serviço nenhum. O valor salvo continua.
- **Extras acima da cota:** o texto diz "por enquanto só são contados aqui: nada é cobrado sem aviso antes" (hoje não são cobrados).
- **Interruptores salvam na hora** (agendamento online, regras, quem atende, sinal, fidelidade, recursos, permissões); texto continua com Salvar.
- **"Melhorar plano" no topo:** só para o dono, só no Grátis (no teste e nos pagos some). Leva à aba Plano e uso, nos planos.
- **Uso do link** ficou só em Plano e uso (antes aparecia repetido em Agendamento online).

## Novas (17/12) — sinal por Pix
- **Quem tem:** todos os planos pagos (Solo para cima); o Grátis não. Só agendamento pelo link pede sinal; painel e serviço coberto pelo
  plano do cliente nunca pedem.
- **Padrões:** 30% do valor e 1 hora para pagar (10 min a 1 dia). Valor fixo nunca passa do preço. Horário que começa antes do prazo: o
  prazo acaba no horário.
- **Se a equipe tocar em "Confirmar"** sem o sinal, o agendamento não é mais cancelado sozinho (ela decidiu). Remarcar leva o sinal junto,
  pago ou não, com o mesmo prazo.
- **Quem marca "Sinal recebido":** as mesmas pessoas que mudam o status do agendamento (profissional também, nos próprios). Dá para desfazer.
- **A chave não pode ser apagada** enquanto houver agendamento esperando sinal nela (só trocada).
- **Agendamento cancelado por falta de sinal conta na cota do link** do mês, como qualquer agendamento pelo link.
- **O código Pix leva um identificador** (10 letras e números do agendamento) para achar o pagamento no extrato. Se algum banco recusar,
  trocar por `***`.
- **Termos:** o Punctual não recebe nem devolve o sinal; devolução é com o negócio. Data dos textos foi para 17/12 (cadastros novos gravam essa versão).
- **Card do sinal (20/12):** a descrição diz "se ele faltar, você decide se devolve ou não" em vez de prometer que o sinal fica com o dono (a regra é de cada negócio).

## Novas (15/12)
- **Plano Dupla** (R$ 69,90, 2 pessoas, 500 pelo link, PDF de 2 meses): tem tudo do Solo mais o relatório de comissão. Comanda, planos
  de clientes e endereço do link seguem só do Equipe para cima, para ele continuar valendo os R$ 99,90.
- **Link sem limite em todos os pagos:** não mudei. Deixei claro no `/llms.txt` que o limite conta só o que vem pelo link. Quer liberar?
- **Quem já está no teste** continua nele até acabar; só cadastro novo começa no Grátis.
- **Quem desce para o Solo** segue cobrando e atendendo os assinantes que já tem, sem criar plano nem incluir gente.
- **Devolução em 7 dias** aparece na página de preços no lugar do teste (já estava nos Termos, é a lei).
- **Comissão por serviço/produto (Negócio):** quem desce de plano continua pagando as exceções que já tinha e só pode remover (a comissão
  de ninguém muda sozinha). "Usar para toda a equipe" copia as exceções na hora: quem entrar depois começa sem nenhuma.
- **Trocar o profissional** de um atendimento recalcula também os produtos, se um dos dois tiver exceção naquele produto.
- **Origem do cadastro:** fica só em memória até a pessoa criar a conta. Quem fecha a aba e volta outro dia conta como "direto".
  A Política de privacidade ganhou um parágrafo sobre isso e a data dos textos mudou para 15/12.

## Novas (14/12)
- O texto do `/llms.txt` (o que a IA lê sobre o Punctual) é meu: confira se descreve o produto do jeito que você quer.
  Fica em `bizly-frontend/src/app/llms.txt/route.ts`.

- **Cliente apagado:** o nome também sai das mensalidades no financeiro e dos avisos do sino (o valor fica). Avisos de outra pessoa
  com nome idêntico perdem o nome junto. Quem foi apagado antes desta mudança ainda pode aparecer no financeiro.

- **Asaas, regras que escolhi:** primeira fatura vence no fim do teste (ou em 2 dias, sem teste); mais de 7 dias de atraso encerra
  a assinatura e a conta vai para o Grátis; plano maior cobra só a diferença dos dias que faltam (mínimo de R$ 5, do
  Asaas) e vale na hora; plano menor fica para o fim do período pago; plano menor que a equipe é recusado.
- **Indicação de plano** conta todo atendimento como se viesse pelo link. Quem trabalha sozinho e passa pouco de 200 por mês
  recebe o Equipe, mas o Solo com extras (R$ 0,15 cada) sai mais barato até uns 530 por mês. Decida se quer mostrar isso.
- **Guias novos** (comissão, plano mensal, link de agendamento): leia antes de publicar. O de comissão cita a Lei do Salão
  Parceiro e manda falar com o contador; as contas usam valores de exemplo.
- **Preços novos:** o controle de equipe saiu da calculadora e foi para os planos, começando em 2 profissionais (antes 1), então o Equipe aparece indicado de
  cara. `/precos` já diz que aceita Pix, boleto e cartão: só publique junto com o Asaas ligado.
- **Cartão salvo na troca de plano:** o plano novo cobra sozinho no mesmo cartão. Quem cancelou e voltou escolhe de novo como
  pagar: não cobro um cartão de antes do cancelamento.
- **Reembolso em 7 dias é manual:** você devolve pelo painel do Asaas e o plano cai sozinho no Punctual. Quem subiu de plano tem
  dois pagamentos (o mês e a diferença): devolva os dois. Devolver só um não muda nada; aí decida em `/admin`. Boleto o
  Asaas não estorna: devolva por Pix e mude o plano em `/admin`.

- **Endereço no site:** publicado só cidade/UF e e-mail, sem rua. O decreto fala em endereço físico e eletrônico;
  confirmar com contador ou advogado se basta.

## Novas (11/12)

- **Limpeza de contas grátis (60 + 30 dias, você decidiu):** "atividade" é login de qualquer pessoa da empresa ou
  agendamento novo (o link online pode estar em uso sem ninguém logar). O aviso é manual: você vê a marca no
  /admin e manda WhatsApp. A tarefa roda a cada 6 h dentro da API; a primeira exclusão real só acontece 30 dias
  depois de a marca aparecer. Teste com banco: `BIZLY_TEST_DB_URL=... go test ./internal/httpapi -run Cleanup`.

- **CSP aplicada direto**, não em report-only (não há para onde mandar relatórios). `script-src` mantém
  `'unsafe-inline'` porque o Next injeta scripts inline; nonces deixariam todas as páginas dinâmicas.
- **Exclusão de conta é manual**, por pedido no e-mail de suporte, com `deploy/oracle/delete-account.sql`. Um botão
  no app fica para depois do Asaas (precisa cancelar a cobrança antes).
- **Aceite dos termos:** só o dono, no cadastro (quem entra por convite fica sem). A versão é a data do texto
  (`termsVersion` em `auth.go`): mude junto quando alterar Termos ou Privacidade.
- **CSV:** `;` em pt-BR e `,` em inglês (o que o Excel espera); células que começam com `= + - @` ganham `'` na
  frente para não virarem fórmula.
- **Login sem token no corpo:** nenhum cliente usava. Um app nativo no futuro teria que voltar com ele.

- **Backup fora da VPS:** `gpg` simétrico (senha em `/etc/bizly/backup.pass`, gerada no setup) + `rclone` para um
  bucket S3 (R2 ou B2), 30 dias lá. Escolhido por não precisar de serviço pago nem de chave pública para gerenciar.
  **Sem a senha guardada fora do servidor, a cópia não serve:** guarde no gerenciador de senhas.
- `setup.sh` cria 2 GB de swap em máquina com menos de 6 GB sem swap (o build do Next passa de 2 GB).
- Os 3 `window.location.href` marcados como intencionais para a regra nova do eslint (recarregar a página inteira
  ao perder a sessão é o objetivo).

## Novas (10/12)

- **Fotos guardadas no Postgres** (tabelas `company_logos` e `user_photos`, 256 px, ~15 KB cada): o backup diário já leva
  as fotos e não precisa de serviço de arquivos. Se um dia pesar, mover para um storage (R2) é trocar só `pictures.go`.
- **Fotos são públicas por endereço** (`/api/v1/public/pictures/...`): o logo e as fotos de quem atende aparecem na página
  de agendamento. O endereço leva um id aleatório; o de quem não atende pelo link não aparece em lugar nenhum público.
  A dica embaixo do botão avisa onde a foto aparece. Para a política de privacidade: foto é dado pessoal enviado pela
  própria pessoa, removível a qualquer momento ("Remover").
- Funcionário escolhe a própria foto; só dono e admin trocam o logo.

## Novas (09/12)

- Serviço fora do link (10/12): se um cliente tentar remarcar pelo link um atendimento desse serviço, a página não
  acha o serviço; ele precisa cancelar e falar com o negócio. Achei aceitável; posso liberar a remarcação se quiser.
- Auditoria: nenhuma página do site pode ser aberta dentro de outro site (iframe). Se quiser oferecer a página de
  agendamento embutida no site do salão, libero só `/book/*`.
- Auditoria: limites de tempo da API: 30 s para receber o pedido, 60 s para responder (o PDF mais pesado leva ~0,1 s).
- Exemplos dos campos de nome do negócio falam de barbearia ("Barbearia do Centro", "Barbearia do Zé"). Trocar por
  algo neutro ("Studio Bela Vista") se quiser servir manicure e estética também.

- Trocar o e-mail da conta agora pede a senha atual (o campo aparece só quando o e-mail muda).
- Limite de login por e-mail (10 em 15 min): quem errar a senha de outra pessoa 10 vezes trava o login dela por 15 min
  (até com a senha certa). Deixei assim (é o comum); a saída seria um CAPTCHA depois de alguns erros.

- Legal (detalhes em [LEGAL.md](LEGAL.md)): escrevi nos Termos que, depois dos 7 dias, o cancelamento é sem multa e o
  plano vale até o fim do período pago. Confirme se é essa a regra.
- Cliente excluído aparece como "Cliente excluído" (em português, também para quem usa o painel em inglês).
- Contas Grátis abandonadas: apagar depois de quanto tempo sem login (com aviso antes)? Hoje ficam para sempre.
- Botão "Excluir conta" e exportação em CSV: faço? Hoje a exclusão é por e-mail e a exportação, só em PDF.
- Atalhos na barra lateral: escolhi Horário de funcionamento, Agendamento online e Fidelidade, só para dono/admin.
  Troco ou acrescento (Recursos, Negócio...) se preferir.
- Mensalidade em aberto: a regra é "o período de hoje foi marcado como pago". Plano recém-assinado já bloqueia até o
  dono marcar o primeiro pagamento. A equipe no painel ainda agenda o assinante, mas pelo preço normal (sem plano).
- Grátis com equipe: os outros veem "acesso pausado" e saem; os atendimentos marcados com eles continuam na agenda
  do dono. O link só agenda com o dono.
- Mensagem do lembrete: até 600 caracteres; campos em português ou inglês ({nome} ou {name}). Salvar o texto padrão
  sem mudar nada continua seguindo o padrão (e a tradução).
- Pedido de ativar avisos no app: para de vez depois da 3ª recusa naquele aparelho.
- A landing citava o concorrente ("Horim", "horim.app") em 4 textos: trocado por Punctual.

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
- **Decididos em 09/12:** comanda (só conta no caixa concluída; recusa sem estoque, mas com "Vender mesmo assim",
  que não mexe no estoque; equipe lança, gerente cadastra; recurso pago); cliente fixo grátis, até 26, pula datas
  ocupadas; sumidos 1,5× o intervalo (mín. 21 dias, chamado sai por 14); visita conta sem "concluído", com o aviso
  "atendimentos passados sem desfecho" no painel; cartão visível na página com nome + telefone; teste de **30 dias**;
  Grátis como está; plano pelo link comum com o telefone do assinante (ideia de conta de cliente no TODO); plano vale
  R$ 0 no faturamento; prazo para o cliente cancelar/remarcar escolhido por cada negócio (padrão: até a hora);
  contato dos avisos do celular com o e-mail do dono; qualquer pessoa da equipe dá o prêmio do cartão; lembretes
  (quem vê e o texto) e botões rápidos seguem permissões configuráveis; mensalidade em aberto bloqueia o agendamento
  online do assinante (página só leitura); Grátis com equipe: só o dono continua; suporte por e-mail + sugestões;
  política de cookies; logo atual até ter designer; demais itens de 03/12 e 07/12 mantidos como estão.
- **Mudados em 03/12:** endereço antigo do link redireciona por 30 dias com aviso; o painel avisa (sem bloquear) ao
  marcar fora do horário do profissional.
- **Para o produto final:** uma conta = uma empresa e convite por link servem para o MVP, mas repensar. Render
  (Virginia) + Vercel Hobby até o primeiro pagante; aí muda para VPS no Brasil.
- **Benchmark (03/12):** conta de teste com 14 dias de uso real ocupa ~110 KB; 1.000 testes ≈ 110 MB. Sem apagar
  contas de teste por enquanto; rever se o banco passar da metade do plano.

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
