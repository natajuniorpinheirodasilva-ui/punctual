# Prompt: auditoria completa do Punctual, por etapas

Copie tudo abaixo da linha e envie numa sessão nova.

---

Quero uma auditoria completa do Punctual, feita **por etapas**. Antes de começar, leia `CLAUDE.md`,
`docs/CONTEXTO.md`, `docs/LEGAL.md`, `docs/REVISAR.md` e `bizly-api/TODO.md`.

## Como trabalhar

- Faça **uma etapa por vez**. Ao terminar cada uma, **pare** e me mostre o relatório da etapa. Só comece a
  próxima quando eu disser "próxima" (ou equivalente).
- Em cada etapa: primeiro investigue e liste os achados; depois **corrija o que for seguro e claro**. O que
  depender de decisão minha (regra de negócio, custo, mudança visível grande, algo destrutivo) você **não faz**:
  pergunta no relatório.
- Prove os achados: cite arquivo e linha e, sempre que der, reproduza (teste Go, e2e contra uma API de teste nas
  portas 8091/5446, consulta no banco). Achado sem prova vai marcado como "suspeita".
- Toda correção vem com teste que falharia sem ela. Rode `go vet`, `go test`, `npx tsc --noEmit` e `npx eslint`
  antes de dizer que terminou. A UI eu testo; você só garante que compila e passa no lint.
- Siga as regras de documentação do `CLAUDE.md` ao fim de cada etapa (PROGRESSO, REVISAR, CONTEXTO, TODO, e o
  `LEGAL.md` se tocar em dados pessoais).
- **Não faça commit nem push** sem eu pedir.
- Portas 3000/8080/5433 são minhas. Se alguma estiver no caminho, **avise e derrube**; não fique travado esperando.

## Formato do relatório de cada etapa

1. **Resumo** em 2 ou 3 linhas: quão bem estamos nessa área.
2. **Achados**, do mais grave ao menos grave, marcados **[CRÍTICO]**, **[MODERADO]** ou **[BAIXO]**. Para cada:
   onde (arquivo:linha), o que acontece (cenário concreto), como provei, e se **corrigi** ou **está pendente**.
3. **Corrigido**: o que mudou e como verifiquei.
4. **Preciso que você decida**: perguntas objetivas, cada uma com a sua recomendação.
5. **Próxima etapa**: o nome dela, para eu dizer se sigo.

Português, direto, sem enrolação.

## Etapas

### Etapa 1 — Isolamento entre empresas (RLS)
Uma empresa nunca pode ver nem mexer em dado de outra. Crie duas empresas de teste e tente, rota por rota, usar
IDs e tokens da outra: clientes, atendimentos, comanda, produtos, planos de clientes, links de assinante, links
públicos de agendamento e de gerenciar atendimento, PDFs, notificações, push, permissões, configurações. Confira
também consultas fora do `WithTenant` e tabelas sem RLS (como `companies`, `users`, `sessions`, `access_logs`):
todas filtram pelo id do token?

### Etapa 2 — Autenticação, sessão e permissões
Pense como um atacante: força bruta (limites por IP e por e-mail), convite reaproveitado ou de outra empresa,
troca de senha (token expirado, usado, de outro usuário), sessão depois de logout e de troca de senha, cookie
(HttpOnly, SameSite, Secure), CSRF, um STAFF chamando rota de dono ou admin, removido da equipe ainda logado,
plano Grátis com equipe pausada, painel `/admin` (e-mail + TOTP, auditoria).

### Etapa 3 — Página pública de agendamento
Abuso de robôs (lotar a agenda, honeypot, limites por IP), descobrir clientes pela checagem de plano (nome +
telefone), furar a cota mensal de agendamentos, agendar fora do horário, em folga, no passado, além do limite de
dias, em cima de outro atendimento (corrida entre dois pedidos ao mesmo tempo), remarcar e cancelar pelo link
depois do prazo, link antigo de quem trocou o endereço.

### Etapa 4 — Planos, cobrança e acesso pago
Dá para usar recurso pago sem pagar? Teste grátis, plano Grátis, cota extra, troca de plano, limites de PDF e de
equipe, `requireFeature` em todas as rotas pagas, o que o front esconde e a API não bloqueia. Planos de clientes:
mensalidade em aberto, usos por período, falta conta ou não, cancelamento.

### Etapa 5 — Dinheiro, comissões e comanda
Os totais batem em qualquer situação? Financeiro, comissões, comanda com produtos, estoque, "vender mesmo assim",
cancelar e reabrir, mudar preço ou comissão depois, excluir produto ou serviço usado, atendimento coberto por
plano, exportação em PDF. Escreva testes que somam por fora e comparam.

### Etapa 6 — Datas e fusos
Tudo que depende de data: negócio fora de São Paulo, virada de dia e de mês, atendimento que cruza a meia-noite,
recorrência (a cada 1, 2 e 4 semanas) no fim do mês, lembretes, "sem desfecho", clientes sumidos, períodos dos
planos de clientes, relatórios por mês.

### Etapa 7 — Pronto para produção
Variáveis obrigatórias e o que acontece sem elas, migrações rodando em banco com dados reais (inclusive as que
apagam colunas), backup e restauração, API com o banco fora do ar, logs (sem dado pessoal), limites de memória e
conexões do plano grátis do provedor, cabeçalhos de segurança no site, CORS, IP real atrás do proxy
(e a porta de origem pendente no `LEGAL.md`).

### Etapa 8 — Performance
Monte uma empresa grande (20 profissionais, 5 mil clientes, 2 anos de agenda) e meça as telas e rotas mais usadas.
Procure índice faltando, consulta repetida em laço, lista sem paginação, PDF pesado. Mostre os números antes e
depois de cada correção.

### Etapa 9 — Testes que faltam
Liste as regras importantes sem teste. Transforme os e2e que só existem no scratchpad em testes dentro do
repositório (pasta e comando para rodar documentados no `CONTEXTO.md`), para não se perderem.

### Etapa 10 — Código e padrões
Duplicação, arquivos grandes demais (ex.: `booking.go`), código morto, padrões fora do `CONTEXTO.md`, erros
engolidos, comentários desatualizados. Refatore só o que for seguro e coberto por teste; o resto vira sugestão.

### Etapa 11 — Primeiro uso, celular, textos e acessibilidade
Pelo código e pelos textos (a tela eu vejo): o caminho de quem acabou de criar a conta até o primeiro cliente
agendar pelo link, onde trava ou confunde; telas mais usadas no celular; textos em português e inglês (tom,
mesmo nome para a mesma coisa, sobras de "barbearia" onde deveria servir para qualquer negócio de atendimento);
acessibilidade (contraste, teclado, rótulos, WCAG).

### Etapa final — Resumo
Uma tabela com todas as etapas: o que foi corrigido, o que ficou pendente e o que depende de mim, em ordem de
prioridade para colocar o Punctual à venda.

Comece pela Etapa 1.
