# Aparecer no Google, no Bing e nas IAs

Plano de 15/12/2026 (branch `seo`). Situação: base técnica pronta (17 páginas rápidas, dados estruturados, `llms.txt`, IndexNow,
robôs de IA liberados). Falta assunto que as pessoas buscam e, principalmente, **outros sites falando do Punctual**: numa busca de
teste por "Punctual agenda online barbearia" só vieram concorrentes (Koalendar, Booksy, SimplyBook).

Estudos de mercado (de empresas do ramo; use como direção, não como número exato) dizem que a maior parte das recomendações das IAs
vem de sites de terceiros, e que a lista "os melhores" feita pela própria marca é citada, mas quase sempre recomenda outra.

## No site (Claude)

1. [x] (15/12) **Calculadora de comissão** (`/ferramentas/comissao`), sem cadastro. A busca não achou nenhuma pronta para barbeiro.
2. [x] (15/12) **Agenda online grátis** (`/agenda-gratis`): o plano Grátis existe e nenhuma página responde a essa busca.
3. [x] (15/12) **Como escolher um sistema para barbearia** (`/guia/...`): o que testar, custo conforme a equipe cresce e quando o
   Punctual *não* serve. Sem citar concorrente nem preço deles.
4. [ ] **Central de ajuda em páginas separadas**: adiado. Cada seção tem de 38 a 194 palavras; separar agora criaria 14 páginas
   ralas, que os buscadores desprezam. Fazer quando houver texto e prints para cada assunto.
5. [ ] **Página "Sobre"**: quem faz, desde quando, contato. Precisa do que o dono aceita publicar.
6. [x] (15/12) Instagram e Facebook no rodapé e nos dados da empresa (`lib/social.ts`). Falta o TikTok, quando existir.
7. [ ] Depoimento e caso real de cliente, com autorização. Nunca inventar nota ou avaliação.

## Fora do site (dono)

1. [ ] **Bing Webmaster Tools**: entrar e importar do Google Search Console. O ChatGPT usa o Bing entre as fontes de busca.
2. [x] **Instagram e Facebook** (`punctual.agendamentos`). Criar o TikTok com o mesmo nome. Em todos, sempre com a mesma frase: "agenda online para barbearia e salão".
3. [ ] **Cadastros de software**: B2B Stack, Capterra/GetApp, AlternativeTo, Product Hunt.
4. [ ] **Listas que já aparecem**: pedir teste a quem escreve, ex.: Hackceleration ("melhor sistema para barbearia em 2026").
5. [ ] **Avaliações reais** dos primeiros clientes nesses cadastros. Sem comprar nem trocar por desconto.
6. [ ] Clientes com o link de agendamento na bio e no Perfil da Empresa no Google.

## Medir (uma vez por mês)

Search Console: impressões, cliques e buscas. IAs: perguntar ao ChatGPT, Gemini, Claude e Perplexity, em conversa nova, "qual sistema
de agendamento para uma barbearia com 3 profissionais?" e anotar se o Punctual aparece e quais sites foram citados.
