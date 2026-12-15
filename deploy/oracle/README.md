# Deploy num servidor Linux (VPS paga ou Oracle Cloud grátis)

> **Serve para qualquer VPS com Ubuntu 24.04** (x86_64 ou ARM), por exemplo 2 vCPU / 4 GB numa VPS paga. Nesse caso,
> pule a parte da Oracle (passos 1 e 2: criar a conta e a máquina): crie a VPS no painel do provedor, aponte o domínio
> para o IP dela e siga a partir do passo 3. Em máquina com menos de 6 GB sem swap, o `setup.sh` cria 2 GB de swap
> para o build do Next. A Oracle grátis hoje exige CNPJ para contas do Brasil.

Tudo numa máquina só: **Caddy** (HTTPS) → **Next** (porta 3000) → **API Go** (porta 8080) → **Postgres 17**.
Só o Caddy fica exposto na internet; o resto escuta em `127.0.0.1`.

```
internet ──443──> Caddy ──> Next :3000 ──/api/*──> API :8080 ──> Postgres :5432
```

Arquivos desta pasta:

| Arquivo | Para quê |
|---|---|
| `setup.sh` | Instala tudo e sobe o sistema (rodar uma vez; pode repetir sem perder dados) |
| `update.sh` | Puxa a `main`, faz backup, recompila e reinicia |
| `indexnow.sh` | Chamado pelo `update.sh`: avisa o Bing das páginas que mudaram no sitemap |
| `build.sh` | Compila a API e o Next (usado pelos dois acima) |
| `backup.sh` | Backup diário do banco às 03:30, guarda 14 dias; cópia criptografada fora da máquina (opcional) |
| `*.service`, `*.timer` | Serviços do systemd |
| `Caddyfile` | HTTPS e proxy |

---

## 1. Criar a conta

1. Crie a conta em <https://www.oracle.com/cloud/free/>. Pedem cartão só para verificar; o plano Always Free não cobra.
2. **Região (home region):** escolha **Brazil East (São Paulo)** ou **Brazil Southeast (Vinhedo)**. Não dá para trocar depois.

## 2. Criar a máquina

1. Menu ☰ → **Compute → Instances → Create instance**.
2. **Image:** *Change image* → **Canonical Ubuntu 24.04**.
3. **Shape:** *Change shape* → **Ampere** → `VM.Standard.A1.Flex` com **2 OCPU e 12 GB** de memória
   (o grátis vai até 4 OCPU e 24 GB no total).
4. **SSH keys:** *Generate a key pair for me* → **Save private key**. Guarde o arquivo `.key`: sem ele não entra na máquina.
5. **Create**. Quando ficar *Running*, copie o **Public IP address**.

> "Out of capacity" ao criar? Falta máquina ARM na região naquele momento. Tente outro *Availability domain*
> ou de novo mais tarde.

## 3. Abrir as portas 80 e 443

Na página da instância → **Subnet** (link) → **Security Lists** → a lista padrão → **Add Ingress Rules**:

| Source CIDR | IP Protocol | Destination port |
|---|---|---|
| `0.0.0.0/0` | TCP | `80` |
| `0.0.0.0/0` | TCP | `443` |

(O firewall de dentro do Ubuntu o `setup.sh` abre sozinho.)

## 4. Entrar na máquina

No PowerShell do Windows (troque o caminho da chave e o IP):

```powershell
icacls C:\caminho\ssh-key.key /inheritance:r /grant:r "$($env:USERNAME):R"
ssh -i C:\caminho\ssh-key.key ubuntu@IP_DA_MAQUINA
```

## 5. Baixar o código

Na máquina:

```bash
sudo useradd --system --create-home --home-dir /opt/bizly --shell /bin/bash bizly
sudo -u bizly ssh-keygen -t ed25519 -N "" -f /opt/bizly/.ssh/id_ed25519
sudo cat /opt/bizly/.ssh/id_ed25519.pub
```

Copie a linha que apareceu e cadastre no GitHub: repositório → **Settings → Deploy keys → Add deploy key**
(deixe **sem** "Allow write access"). Depois:

```bash
sudo -u bizly ssh -o StrictHostKeyChecking=accept-new -T git@github.com   # responde "successfully authenticated"
sudo -u bizly git clone git@github.com:SEU_USUARIO/Bizly.git /opt/bizly/app
```

## 6. Escolher o endereço

Sem comprar domínio: use **`IP.sslip.io`**, que aponta para o seu IP sozinho e aceita HTTPS.
Ex.: IP `150.230.10.20` → endereço `150.230.10.20.sslip.io`.

Com domínio próprio: crie um registro **A** apontando para o IP e use esse nome.

## 7. Instalar e subir

```bash
sudo bash /opt/bizly/app/deploy/oracle/setup.sh 150.230.10.20.sslip.io
```

Leva uns 5 a 10 minutos (instala Postgres, Go, Node e Caddy e compila tudo). No fim, abra
`https://150.230.10.20.sslip.io`. O primeiro acesso pode demorar alguns segundos enquanto sai o certificado.

As senhas do banco e o segredo dos tokens são gerados sozinhos em `/etc/bizly/api.env` (só o root lê).

---

## Pagamento dos planos (Asaas)

1. Conta de **produção** do Asaas aprovada. Gere a chave de API e ponha em `/etc/bizly/api.env`, entre aspas simples (ela
   começa com `$`), junto com um token inventado por você (`openssl rand -hex 32`):

   ```
   ASAAS_API_KEY='$aact_prod_...'
   ASAAS_WEBHOOK_TOKEN=...
   ```
2. No Asaas, **Integrações → Webhooks**: URL `https://SEU_DOMINIO/api/v1/webhooks/asaas`, o mesmo token, envio sequencial e os
   eventos de cobranças. Ponha seu e-mail: depois de 15 falhas seguidas o Asaas para a fila e avisa por lá.
3. `systemctl restart bizly-api` e procure `plan payments on` em `journalctl -u bizly-api`.

Ao apagar uma conta à mão (`delete-account.sql`), cancele antes a assinatura dela no Asaas, ou ele continua cobrando.

## Atualizar depois de um push

```bash
sudo bash /opt/bizly/app/deploy/oracle/update.sh
```

Faz um backup, puxa a `main`, recompila e reinicia. Migrations novas rodam quando a API sobe. Termina com erro se o site
não voltar. Não desfaz a atualização sozinho.

### Sozinho, depois dos testes

Com a variável `AUTO_DEPLOY=true` no GitHub, todo push na `main` roda a execução **Deploy** (só testes). A cada 5 minutos a VPS
pergunta ao GitHub qual foi o último commit aprovado e, se for novo, roda o `update.sh` nele. Se falhar, tenta 3 vezes e
para até vir outro commit. O botão **Actions → Deploy → Run workflow** faz o mesmo à mão.

Instalar uma vez, como root (repita se `pull-deploy.sh` ou os `bizly-deploy.*` mudarem):

```bash
cd /opt/bizly/app/deploy/oracle
install -m 755 pull-deploy.sh /usr/local/sbin/bizly-pull-deploy
install -m 644 bizly-deploy.service bizly-deploy.timer /etc/systemd/system/
systemctl daemon-reload && systemctl enable --now bizly-deploy.timer
```

```bash
journalctl -u bizly-deploy -n 50             # o que aconteceu nas últimas vezes
cat /var/lib/bizly-deploy/deployed           # commit no ar
rm -f /var/lib/bizly-deploy/failed           # tentar de novo um commit que falhou 3 vezes
systemctl disable --now bizly-deploy.timer   # desligar
```

A consulta usa a API pública do GitHub: **se o repositório virar privado, ela para** e vai precisar de um token.

## Ver se está tudo bem

```bash
systemctl status bizly-api bizly-web caddy postgresql
journalctl -u bizly-api -f        # logs da API (Ctrl+C para sair)
journalctl -u bizly-web -f        # logs do Next
```

## Backups

- Ficam em `/var/backups/bizly/` (um por dia, 14 dias). Rodar um agora: `sudo systemctl start bizly-backup`.
- **Cópia fora da máquina (faça antes de ter clientes):** se a VPS sumir, os backups locais somem junto. O backup
  diário também manda uma cópia **criptografada** para um bucket S3 (Cloudflare R2 ou Backblaze B2, grátis nesse
  volume) e apaga lá as com mais de 30 dias.
  1. Crie um bucket (ex.: `punctual-backups`) e uma chave de acesso só para ele.
  2. Na máquina, crie `/etc/bizly/backup.env` (exemplo para o R2; no B2 troque `PROVIDER` e `ENDPOINT`):

     ```bash
     sudo tee /etc/bizly/backup.env >/dev/null <<'CONF'
     BACKUP_REMOTE=offsite:punctual-backups
     RCLONE_CONFIG_OFFSITE_TYPE=s3
     RCLONE_CONFIG_OFFSITE_PROVIDER=Cloudflare
     RCLONE_CONFIG_OFFSITE_ACCESS_KEY_ID=...
     RCLONE_CONFIG_OFFSITE_SECRET_ACCESS_KEY=...
     RCLONE_CONFIG_OFFSITE_ENDPOINT=https://SEU_ID.r2.cloudflarestorage.com
     CONF
     sudo chmod 600 /etc/bizly/backup.env
     sudo systemctl start bizly-backup && sudo journalctl -u bizly-backup -n 5
     ```

     O log deve terminar com `copied off-site`.
  3. **Guarde a senha da criptografia fora do servidor** (gerenciador de senhas): `sudo cat /etc/bizly/backup.pass`.
     Sem ela, a cópia externa não abre.
  4. **Teste a restauração uma vez** (no seu PC ou numa máquina nova): baixe um `.dump.gpg` do bucket,
     `gpg --decrypt --output bizly.dump ARQUIVO.dump.gpg` (pede a senha) e restaure como abaixo.
- Para levar um backup para o seu PC na mão. Na máquina:

  ```bash
  sudo sh -c 'cp "$(ls -t /var/backups/bizly/*.dump | head -1)" /tmp/bizly.dump && chmod 644 /tmp/bizly.dump'
  ```

  No PowerShell do seu PC (depois apague o `/tmp/bizly.dump` da máquina):

  ```powershell
  scp -i C:\caminho\ssh-key.key ubuntu@IP:/tmp/bizly.dump .
  ```

- Restaurar (apaga o que está no banco e põe o backup):

  ```bash
  sudo systemctl stop bizly-api
  sudo -u postgres pg_restore --clean --if-exists -d bizly /var/backups/bizly/ARQUIVO.dump
  sudo systemctl start bizly-api
  ```

## Problemas comuns

| Sintoma | O que ver |
|---|---|
| Site não abre / certificado falha | Portas 80 e 443 da etapa 3; `journalctl -u caddy -n 50` |
| "502" no navegador | `journalctl -u bizly-web -n 50` e `journalctl -u bizly-api -n 50` |
| API não sobe | `/etc/bizly/api.env` existe? `systemctl status postgresql` |

## Bom saber

- A Oracle pode **recuperar máquinas Always Free paradas** (CPU quase zero por uma semana). Com uso de verdade isso
  não acontece; para garantir, dá para converter a conta para *Pay As You Go*: continua sem cobrar dentro dos
  limites grátis.
- O cookie de sessão sai com `Secure` (só HTTPS) porque a API roda com `APP_ENV=production`.
- O Caddy sobrescreve o `X-Forwarded-For` com o IP real, então os limites por IP (login, cadastro, agendamento
  online) contam cada visitante separado.
