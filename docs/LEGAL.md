# Conformidade legal (LGPD, Marco Civil, CDC)

Auditoria feita em 09/12/2026 comparando o código com as leis brasileiras e com os textos de
[Termos](../bizly-frontend/src/app/(legal)/terms), [Privacidade](../bizly-frontend/src/app/(legal)/privacy) e
[Cookies](../bizly-frontend/src/app/(legal)/cookies) (textos em `legal.*` de `bizly-frontend/messages/*.json`).
É uma triagem técnica, não parecer jurídico: valide os itens críticos com um advogado antes de cobrar clientes.

**Regra para quem mexer no código:** se mudar que dado é guardado, por quanto tempo ou com quem é compartilhado,
atualize a Política de privacidade e a data `legal.updated` no mesmo commit, e revise este arquivo.

## Modelo (define quem responde pelo quê)

- Assinante (barbearia/salão): B2B, mas pode ser tratado como consumidor pelo CDC (pequeno negócio vulnerável,
  finalismo mitigado do STJ). Os Termos já dizem que nada limita direitos do CDC.
- Dono e equipe: o Punctual é **controlador** dos dados da conta.
- Clientes do negócio (inclusive quem agenda pelo link): o negócio é **controlador**, o Punctual é **operador**.

## Situação

| # | Gravidade | Item | Situação |
|---|---|---|---|
| 1 | Crítico | Identificação do fornecedor (razão social, CNPJ, endereço) | **Pendente: depende do dono** |
| 2 | Crítico | Registros de acesso por 6 meses (Marco Civil, art. 15) | Feito (falta a porta atrás de proxy, ver abaixo) |
| 3 | Moderado | Tokens secretos no log de requisições | Feito |
| 4 | Moderado | Aviso de privacidade na página de agendamento | Feito |
| 5 | Moderado | Excluir cliente deixava nome e observações no histórico | Feito |
| 6 | Moderado | Transferência internacional descrita de forma vaga | **Pendente: depende do deploy** |
| 7 | Moderado | Direito de arrependimento (7 dias) nos Termos | Texto feito; botão de cancelar pronto |
| 8 | Baixo | Exclusão da conta só por e-mail | Pendente (sugestão) |
| 9 | Baixo | Portabilidade só em PDF | Pendente (sugestão) |
| 10 | Baixo | Privacidade não citava push, feedback, telefone/endereço | Feito |
| 11 | Baixo | Conta Grátis abandonada fica para sempre | **Pendente: decisão do dono** |
| 12 | Baixo | Dados de menores | Feito (cláusula nos Termos) |
| 13 | Baixo | Marca "Punctual" sem registro no INPI | Pendente (dono) |

O que já estava certo: senha com argon2id (parâmetros OWASP), segredos só em variáveis de ambiente, nenhum
pixel/analytics/IA/SDK de terceiros, só cookies necessários (sem banner, conforme guia da ANPD), fim do teste
sem cobrança automática, exclusão de cliente é hard delete, isolamento entre empresas por RLS.

## Detalhes

### 1. Identificação do fornecedor — pendente
Decreto 7.962/2013, art. 2º (comércio eletrônico) e LGPD, art. 9º, II exigem nome empresarial, CNPJ e endereço
(físico ou eletrônico) visíveis. Sem CNPJ também não há nota fiscal de serviço.
**Fazer:** abrir o CNPJ; pôr razão social, CNPJ e e-mail no rodapé (`Footer.tsx`) e no topo de Termos e Privacidade.
Antes do primeiro pagamento.

### 2. Registros de acesso — feito
Tabela `access_logs` (migração 00035): evento (`login`, `booking`, `booking_cancel`, `password_reset`), IP, porta,
data/hora (timestamptz, UTC), usuário e empresa quando houver. Gravada em `accesslog.go`; apagada depois de
6 meses + 7 dias (a cada login). Sem FK: sobrevive à exclusão da conta. A aplicação só insere e apaga; lê apenas
a coluna da data (necessária para o `DELETE ... WHERE at <`). Entrega só por ordem judicial, consultando o
banco como dono.
**Falta:** a porta de origem é gravada quando o cliente fala direto com a API e, no VPS, atrás do Caddy (ele repassa
`X-Client-Port`, 09/12). Atrás de outros proxies (Netlify/Cloudflare) fica vazia. Ao fechar o deploy, ver se o proxy repassa a porta (ex.: Cloudflare não repassa por padrão) e, se
der, gravar. O STJ tem exigido a porta lógica dos provedores.

### 3. Tokens no log — feito
O log de requisições grava o modelo da rota (`GET /api/v1/password-reset/{token}`), nunca o caminho real.
Teste: `logroute_test.go`. Cuidado ao criar log novo: não registrar URL, token, e-mail ou telefone.

### 4. Aviso na página de agendamento — feito
Linha abaixo do botão: "Seus dados vão para {negócio}, só para cuidar deste agendamento. Política de privacidade."
Sem checkbox: a base legal é a execução do agendamento, não consentimento.

### 5. Exclusão de cliente — feito
Ao excluir, os atendimentos dele ficam com nome "Cliente excluído" e sem observações (valores e datas ficam para o
financeiro). Notificações do painel com o nome somem sozinhas em 90 dias.

### 6. Transferência internacional — pendente
Resolução CD/ANPD nº 19/2024: transferência para fora do Brasil precisa de mecanismo formal (ex.: cláusulas-padrão)
e informação clara ao titular. A Privacidade hoje diz só "alguns ficam fora do Brasil".
**Fazer quando o deploy estiver definido:** nomear provedores e países (hoje Render/Neon nos EUA, Cloudflare
global), citar que a transferência se apoia nos contratos de tratamento de dados (DPA) deles, e, se possível,
escolher região São Paulo para o banco.

### 7. Arrependimento e cancelamento
Termos agora dizem: desistência em até 7 dias após o primeiro pagamento com reembolso integral (CDC, art. 49);
depois, cancelamento sem multa, valendo até o fim do período pago.
**Quando entrar o Asaas:** botão "Cancelar assinatura" no painel, no mesmo canal da compra (Decreto 7.962, art. 5º),
sem exigir contato.

### 8–13. Baixos
- 8: botão "Excluir conta e dados" (só dono, senha + confirmação, prazo de 30 dias). Hoje é por e-mail, o que a
  lei aceita (art. 18, §3º).
- 9: exportação de clientes e atendimentos em CSV (portabilidade, art. 18, V).
- 11: apagar contas sem login há X meses, com aviso antes. Sem isso a Privacidade diz "enquanto a conta existir".
- 13: busca de anterioridade e pedido no INPI (classes 9 e 42) antes de investir em divulgação.

## Onde cada coisa está registrada nos textos

- Retenção (sessões 30 dias, registros de acesso 6 meses, notificações 90 dias, cliente excluído): `legal.privacy.sections[7]`.
- Dados guardados: `legal.privacy.sections[1]`. Compartilhamento (inclui push do navegador): `legal.privacy.sections[5]`.
- Arrependimento: `legal.terms.sections[2]`. Menores: `legal.terms.sections[4]`.
- Sinal por Pix (17/12/2026): a chave Pix do negócio é publicada na página de agendamento por escolha do dono
  (`legal.privacy.sections[1]`). Chave CPF não é aceita: o Punctual não guarda CPF de ninguém. O dinheiro vai
  direto do banco do cliente para o do negócio; o Punctual não recebe nem devolve (`legal.terms.sections[2]`).
  Por isso não é intermediação de pagamento nem exige CNPJ ou licença do Banco Central.
