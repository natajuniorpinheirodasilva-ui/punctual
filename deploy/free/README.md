# Deploy grátis: Neon + Render + Netlify

O Punctual fica no ar sem servidor próprio e sem cartão:

| Parte | Onde | Plano |
|---|---|---|
| Banco (Postgres 17) | [Neon](https://neon.com) | Free |
| API (Go) | [Render](https://render.com) | Free |
| Site (Next.js) | [Netlify](https://netlify.com) | Free (permite uso comercial) |
| Domínio | [registro.br](https://registro.br) | R$ 40 por ano |

**Limites que você precisa saber:**

- A API do Render **dorme depois de ~15 min sem visitas**. A primeira visita depois disso demora de 30 a 60 s.
  O passo 6 evita isso.
- O banco do Neon também dorme quando ninguém usa, mas acorda em menos de 1 s. O plano grátis tem pouco
  espaço, o que é suficiente para começar.
- Quando passar de uns 10 a 20 pagantes, ou se o Render começar a dormir, leve tudo para uma VPS com o kit
  [deploy/oracle](../oracle/README.md).
- Os limites dos planos grátis mudam com o tempo. Confira na hora de criar as contas.

Todas as contas podem ser criadas com o login do GitHub.

## 1. Banco no Neon

1. Crie um projeto chamado `bizly`, com **Postgres 17** e região **AWS US East 1 (N. Virginia)**.
   A região precisa ser a mesma do Render (passo 2).
2. Em **Connect**, **desligue "Connection pooling"**, escolha o formato **Connection string** (não "psql") e copie.
   Ela começa com `postgresql://neondb_owner:...`. Guarde só a URL, sem `psql` e sem aspas, para o passo 2.

Não precisa criar tabela nem usuário. Quando a API sobe, ela roda as migrações e cria sozinha o usuário
`bizly_app`, que é o usuário sujeito ao RLS. Se esse usuário puder ignorar o RLS, a API se recusa a subir.

## 2. API no Render

1. **New → Blueprint** → escolha o repositório. O Render lê o [render.yaml](../../render.yaml) da raiz.
2. Ele pede só `OWNER_DATABASE_URL`: cole a string do Neon. As outras chaves (`JWT_SECRET`, `DB_APP_PASSWORD`,
   `PROXY_SECRET`) são geradas por ele.
3. Espere o deploy, que leva alguns minutos na primeira vez. Abra
   `https://bizly-api.onrender.com/health`. Tem que aparecer `{"database":"ok","status":"ok"}`.
4. Em **Environment**, copie o valor de `PROXY_SECRET`. Ele vai para a Netlify no passo 3.
5. Avisos no celular (opcional, mas o beta usa): no seu computador, dentro de `bizly-api`, rode
   `go run ./cmd/vapid-keys` e cole as duas linhas em **Environment** (`VAPID_PUBLIC_KEY` e `VAPID_PRIVATE_KEY`).
   A privada fica só no Render. Sem elas, o sino do painel funciona, mas o celular não recebe aviso. Trocar as
   chaves depois obriga cada pessoa a ativar os avisos de novo.

Se o Blueprint pedir cartão, crie pelo caminho manual: **New → Web Service**, com Language **Docker**,
Root Directory `bizly-api`, Instance **Free**, região **Virginia** e Health Check Path `/livez`. As variáveis
são as do `render.yaml`. Gere `JWT_SECRET`, `DB_APP_PASSWORD` e `PROXY_SECRET` com
`openssl rand -hex 32`, ou com qualquer gerador de 64 caracteres.

## 3. Site na Netlify

1. **Add new site → Import an existing project** → GitHub → escolha o repositório.
2. Em **Base directory**, coloque `bizly-frontend`. O resto vem do [netlify.toml](../../netlify.toml), na raiz do repositório,
   e o Next.js é detectado sozinho.
3. Em **Environment variables**, crie:
   - `API_URL` = o endereço do Render, por exemplo `https://bizly-api.onrender.com` (sem barra no fim);
   - `ORIGIN_SECRET` = o `PROXY_SECRET` copiado do Render;
   - `SITE_URL` = `https://punctual.com.br` (o domínio do passo 4; usado no sitemap, no Google e na prévia dos links);
   - `NEXT_PUBLIC_SUPPORT_WHATSAPP` = seu WhatsApp de suporte, só dígitos com 55 (ex.: `5511999998888`). Aparece no
     rodapé, nas sugestões e em "Esqueci a senha". Sem ele o botão some;
   - `SUPPORT_CONTACT` = o contato que aparece nos termos e na privacidade (e-mail ou WhatsApp).

   Mudou alguma dessas: **Deploys → Trigger deploy**, porque algumas entram no build.
4. **Deploy**. O site fica em `https://<nome>.netlify.app`.

**Como funciona:** o navegador só fala com a Netlify. As chamadas `/api/*` são repassadas para o Render pelo
próprio site ([src/proxy.ts](../../bizly-frontend/src/proxy.ts)), e o cookie de sessão fica no mesmo domínio.
No caminho vai o cabeçalho secreto e o IP real do visitante (o que a Netlify registrou, nunca o que o navegador
mandou). Com o segredo, a API confia nesse IP, e os limites de tentativas (login, cadastro, agendamento) contam
por visitante. Quem chamar o Render direto não tem o segredo, e a API ignora o IP que ele informar.

## 4. Domínio (registro.br + Netlify)

1. No [registro.br](https://registro.br), entre com o CPF e registre `punctual.com.br`.
2. Na Netlify: **Domain management → Add a domain** → `punctual.com.br` → escolha **usar o DNS da Netlify**.
   Ela mostra 4 servidores (`dns1.p0X.nsone.net`...).
3. No registro.br, abra o domínio → **DNS → Alterar servidores DNS** e cole os 4 servidores da Netlify.
   A troca leva de minutos a algumas horas.
4. Quando o domínio funcionar, a Netlify cria o HTTPS sozinha e `www.punctual.com.br` passa a levar para
   `punctual.com.br`.
5. Confira se `SITE_URL` (passo 3) está com o domínio e faça um novo deploy.

## 5. Testar

1. Abra o site, crie uma conta e marque um horário.
2. Confira se o IP está sendo lido certo. No Neon, abra **SQL Editor** e rode:
   ```sql
   SELECT ip, created_at FROM sessions ORDER BY created_at DESC LIMIT 3;
   ```
   O `ip` tem que ser o seu. Para comparar, pesquise "qual é meu ip" no Google.
   Se aparecer um IP interno (`10.x`) ou da Netlify, os limites estão contando todo mundo como uma pessoa só.
   Nesse caso, avise para ajustar.

## 6. Não deixar a API dormir (obrigatório com clientes)

Crie uma conta no [cron-job.org](https://cron-job.org), que é grátis, e programe um `GET` a cada 10 minutos
para `https://bizly-api.onrender.com/livez`. As 750 h/mês do plano grátis do Render cobrem um serviço ligado
o mês todo.

Use `/livez`, não `/health`: o `/health` consulta o banco, mantém o Neon acordado o tempo todo e gasta as
horas grátis dele.

## 7. Acompanhar o Neon (toda semana)

- No Neon, deixe o compute **fixo em 0,25** (Branches → main → Edit compute, sem autoscaling para cima) e com
  **Scale to zero** ligado. O plano grátis dá 100 CU-horas por mês: em 0,25 são umas 400 horas ligado.
- Em **Billing/Usage**, olhe **Compute (CU-hours)**. Passou de ~60 no mês: hora de planejar a VPS. Em 100 o banco
  desliga até o mês virar e o site para.
- A API não tem tarefas automáticas no banco: ele só acorda com uso real (o bot do passo 6 usa `/livez`, que não
  toca no banco).

## Atualizar

É só dar push na `main`. O Render e a Netlify fazem o deploy sozinhos, e as migrações rodam quando a API sobe.
