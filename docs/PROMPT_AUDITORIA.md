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

---

## Resultado da auditoria (09/12/2026)

Não faz parte do prompt: se for reenviar, copie só até "Comece pela Etapa 1."

As 11 etapas foram feitas no commit `0b0eb42`. Foram 9 correções, cada uma com um teste que falhava antes, e
nenhum vazamento entre empresas. Os testes de ponta a ponta ficaram em `bizly-api/e2e/` (`python e2e/run_all.py`;
como subir a API de teste está no README da pasta).

### O que mais importava

1. **Agendamentos online simultâneos furavam a cota do mês.** Com 1 vaga sobrando, 8 pedidos ao mesmo tempo geravam 4
   agendamentos. Agora só 1 entra.
2. **Quem pegasse uma sessão aberta podia tomar a conta.** Bastava trocar o e-mail (não pedia senha) e depois a senha
   pelo novo e-mail. Agora a troca de e-mail pede a senha atual.
3. **Uma conexão lenta podia prender a API para sempre.** Agora há limite de tempo por conexão.
4. **Outro site podia abrir o painel escondido dentro dele** (clickjacking). Agora o site manda os cabeçalhos que
   impedem isso.

### Tabela das etapas

| Etapa | Corrigido | Fica com o dono |
|---|---|---|
| 1. Isolamento entre empresas | PDF de clientes dava erro 500 para todo mundo | — |
| 2. Login e permissões | Trocar e-mail pede a senha atual; excluir cliente só dono e admin (10/12) | — |
| 3. Página pública | Corrida na cota mensal | — |
| 4. Planos e acesso pago | Nada (35 tentativas de usar recurso pago sem pagar, todas barradas) | — |
| 5. Dinheiro e comanda | Comissão prevista ignorava atendimentos cobertos por plano | — |
| 6. Datas e fusos | Nada (Auckland, horário de verão em Lisboa, virada de dia e de mês) | — |
| 7. Produção | Limite de tempo na API; cabeçalhos contra iframe; porta de origem gravada atrás do Caddy (Marco Civil) | Testar uma restauração de backup |
| 8. Performance | "Dias com horário" na página pública: 640 ms → 22 ms | — |
| 9. Testes | 10 suítes no repositório com `run_all.py`; planos de clientes ganharam teste | — |
| 10. Código | Nada a corrigir (sem código morto, erros tratados) | Sugestões no TODO |
| 11. Textos e acessibilidade | 2 campos sem rótulo para leitor de tela | Contraste de duas cores |

Na etapa 8, a empresa de teste tinha 15 pessoas, 5 mil clientes e 2 anos de agenda, e todas as rotas ficaram abaixo
de 165 ms.

### Decisões pendentes (por prioridade)

1. **Testar a restauração de um backup no VPS antes do primeiro cliente.** Na auditoria não deu: o Postgres local
   não traz o `pg_dump`.
2. ~~**STAFF pode excluir cliente.**~~ Decidido em 10/12: só dono e admin.
3. **Contraste abaixo do mínimo de acessibilidade (WCAG):**
   - o cinza claro "subtle" dá 2,97; recomendação: `#6b7285`, que dá 4,52;
   - no tema escuro, texto branco no botão azul dá 4,32.
4. **Iframe bloqueado no site inteiro.** Para embutir a página de agendamento no site do salão, liberar só `/book`.
5. **Travar o login de outra pessoa:** quem erra a senha dela 10 vezes bloqueia o login por 15 minutos. Recomendação:
   deixar assim por ora.
6. **Detalhes menores:**
   - os exemplos dos campos de nome do negócio falam de barbearia;
   - `VAPID_SUBJECT` usa o e-mail pessoal do dono como padrão; trocar pelo de suporte quando ele existir.

As decisões também estão em `docs/REVISAR.md`.

### Não feito

- Análise automática com `staticcheck` (baixar a ferramenta foi bloqueado); o código morto foi procurado à mão.
- As telas novas (campo de senha na troca de e-mail e os rótulos) passaram no `tsc` e no `eslint`, mas não foram
  abertas no navegador.
