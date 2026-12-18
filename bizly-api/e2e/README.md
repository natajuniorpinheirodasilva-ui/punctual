# Testes de ponta a ponta

Scripts Python (só a biblioteca padrão) que atacam e conferem uma API de teste descartável. **Nunca** rode contra a
8080 (a sua) nem contra produção: eles criam empresas, mudam planos pelo admin e travam limites.

## Subir a API de teste (8091, Postgres na 5446)

De `bizly-api/`, em Git Bash:

```sh
go build -o tmp/api-audit.exe ./cmd/api
mkdir -p tmp/data-audit && cp -r .data/cache tmp/data-audit/   # reaproveita o Postgres já baixado
VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... \
APP_ENV=development HTTP_ADDR=127.0.0.1:8091 EMBEDDED_PG=true EMBEDDED_PG_DIR=tmp/data-audit EMBEDDED_PG_PORT=5446 \
DB_NAME=bizly DB_OWNER_USER=bizly_owner DB_OWNER_PASSWORD=ownerpw123 DB_APP_USER=bizly_app DB_APP_PASSWORD=apppw12345 \
JWT_SECRET=e2e-secret-0123456789-abcdefghijklmnop NO_RATE_LIMITS=true \
ADMIN_EMAILS=admin@e2e.test ADMIN_TOTP_SECRET=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ ./tmp/api-audit.exe
```

As chaves VAPID saem de `go run ./cmd/vapid-keys` (só `notifications.py` precisa delas). A senha do dono do banco
(`ownerpw123`) é a que `perfseed` usa.

## Rodar

Conta de verdade começa no Grátis, mas os scripts usam convites, produtos e planos: `teamtrials` dá um teste do Equipe a
cada cadastro desse banco (menos as empresas "Conta nova..."). O `run_all.py` já chama; para rodar um script só, chame uma vez antes.
Os testes Go de cobrança (`BIZLY_TEST_DB_URL`) esperam o Grátis: rode-os **antes**, num banco sem esse gatilho.

```sh
go run ./e2e/teamtrials         # uma vez por banco, antes de rodar um script sozinho
python e2e/run_all.py           # todos (uns 2 minutos)
python e2e/run_all.py --perf    # mais a empresa grande e os tempos
python e2e/money.py             # um só
```

| Script | O que confere |
|---|---|
| `rls_isolation.py` | Uma empresa nunca vê nem mexe em dado de outra, rota por rota |
| `auth_session.py` | Sessão, troca de senha e de e-mail, convites, cargos, membro removido, admin e 2FA. `--limits`: limites de login e cadastro |
| `public_booking.py` | Página pública: horários impossíveis, corrida no mesmo horário, cota, links de gerenciar, endereço antigo. `--limits`: limites por IP |
| `paid_access.py` | Plano Grátis, Solo e atrasado: nada pago sem pagar |
| `money.py` | Painel, relatório de comissões e análises somam igual a uma conta feita à mão |
| `commission_rules.py` | Comissão por serviço e produto (Negócio): recálculo, troca de profissional, descer de plano, outra empresa |
| `deposit.py` | Sinal por Pix: código Pix válido, marcar recebido, prazo vencido libera o horário (na hora e pela tarefa de fundo), remarcar, plano Grátis, outra empresa |
| `tabs.py` | Comanda: estoque, preço vendido, cancelar, a última unidade vendida duas vezes ao mesmo tempo |
| `client_plans.py` | Planos de clientes: usos por período, faltas, mensalidade em aberto, cancelamento |
| `timezones.py` | Empresa em Auckland e Lisboa: "hoje", virada do dia e do mês, horário de verão, recorrência |
| `notifications.py` | Sino e push: quem é avisado, endereços de push aceitos |
| `search_services.py` | Busca sem acento (clientes, lançamentos) e serviços fora do link de agendamento |
| `pictures.py` | Logo e fotos: imagem recodificada, quem pode trocar o quê, página pública, remover |
| `fuzz.py` | Lixo em cada campo, id e busca (uns 9 mil pedidos): recusa com 4xx, nunca quebra (500, conexão caída, demora) |
| `races.py` | Vários cliques ao mesmo tempo: horário, prêmio da fidelidade, mensalidade, vagas do plano, convite, endereço do link |
| `staff_privacy.py` | O que um profissional comum alcança, e o que sobra de um cliente apagado (LGPD) |
| `perf.py` | Empresa com 15 pessoas (`--staff 50` é o teto do Negócio), 5 mil clientes e 2 anos de agenda (`perfseed/`); falha acima de 1 s |

Os `--limits` precisam de uma API **sem** `NO_RATE_LIMITS`. `auth_session.py` termina travando o 2FA do admin por
15 minutos (por isso roda por último); para rodar de novo antes disso, reinicie a API.

No fim: derrube 8091 e 5446 e apague `tmp/`.
