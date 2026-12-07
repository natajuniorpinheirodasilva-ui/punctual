# Marketing e SEO

O que já está no código fica no fim. A parte do dono vem primeiro: nada disso o código resolve sozinho.

## Sua parte (em ordem)

- [ ] **Registrar o domínio** `horim.com.br` (registro.br) e, se der, `horim.app.br` e `usehorim.com`.
- [ ] **Colocar o site no domínio** e definir `SITE_URL=https://horim.com.br` no deploy do frontend
      (sem isso, sitemap, canonical e prévia usam o endereço da Vercel).
- [ ] **Google Search Console:** adicionar o domínio, confirmar a propriedade e enviar `https://horim.com.br/sitemap.xml`.
- [ ] **Bing Webmaster Tools:** importar do Search Console. O ChatGPT busca pelo Bing.
- [ ] **Google Meu Negócio** (Perfil da Empresa) para o Horim, com o link do site.
- [ ] **Instagram do Horim** com o link na bio; postar a calculadora de faltas e os prints do link de agendamento.
- [ ] **Clientes:** pedir para cada negócio colocar o link de agendamento na bio do Instagram e no Google Meu
      Negócio deles. Cada página `/book/...` tem "Agendamento online por Horim" com link para o site.
- [ ] **Aparecer fora do site:** listas e diretórios de SaaS brasileiros, grupos e fóruns de barbeiros e
      cabeleireiros, Reddit. Responder dúvidas de verdade, sem spam.
- [ ] **Revisar os textos** das páginas por ramo e dos guias (são meus, sem a sua voz ainda).
- [ ] **Depoimentos:** quando os primeiros clientes usarem, pedir um texto curto e uma foto (só reais).
- [ ] **Um guia novo por mês:** temas que donos pesquisam (ex.: "quanto cobrar por um corte", "como dividir
      comissão com barbeiro"). Posso escrever o rascunho.

## O que já está no código

- Robôs de busca recebem português; título e descrição com os termos de busca.
- `robots.txt`, `sitemap.xml`, imagem de prévia, canonical em cada página, `noindex` no painel e telas privadas.
- JSON-LD: produto com preços e FAQ (landing e páginas por ramo), artigo (guias), negócio local com serviços
  e preços (página de agendamento de cada cliente).
- Páginas: `/barbearia`, `/salao`, `/manicure`, `/estetica`, `/precos`, `/guia/como-diminuir-faltas`,
  `/guia/mensagem-de-lembrete-whatsapp`. Links para elas no rodapé.
- Página de agendamento de cada cliente com título próprio ("Barbearia X: agende seu horário online").

## Depois

- Endereço próprio para o inglês (`/en`) quando for vender fora.
