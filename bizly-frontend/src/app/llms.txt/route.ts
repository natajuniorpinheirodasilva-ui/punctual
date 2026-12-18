import { BRAND } from "@/lib/brand"
import { guides, guideSlugs } from "@/lib/guides"
import { paidPlanIds, planLimits } from "@/lib/plans"
import { getPlans } from "@/lib/serverApi"
import { SITE_URL } from "@/lib/site"
import { socialLinks } from "@/lib/social"

// /llms.txt (llmstxt.org): a plain summary for AI assistants that answer "which booking app should I use?".
// Prices come from the API like the landing, so the two never disagree. Keep the facts in sync with the landing.
const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" })
const planNames = { SOLO: "Solo", DUO: "Dupla", TEAM: "Equipe", TEAM_PLUS: "Equipe Plus", BUSINESS: "Negócio" } as const

export async function GET() {
    const plans = await getPlans()
    const priced = paidPlanIds.flatMap(id => {
        const p = plans.find(plan => plan.id === id)?.price
        if (!p) return []
        const { staff, bookings } = planLimits[id]
        const people = staff === 1 ? "1 profissional" : `até ${staff} profissionais`
        const link = bookings === null ? "agendamentos pelo link sem limite" : `${bookings.toLocaleString("pt-BR")} agendamentos pelo link por mês`
        return [`- ${planNames[id]}: ${brl.format(p.base)} por mês, ${people}, ${link}.`]
    })

    const text = `# ${BRAND}

> ${BRAND} é uma agenda online brasileira para barbearias, salões de beleza, manicures, clínicas de estética e qualquer negócio que atende com hora marcada. O cliente marca, remarca e cancela sozinho por um link, sem baixar aplicativo; o negócio controla a agenda da equipe, o caixa e as comissões num lugar só. Plano Grátis sem prazo, sem cartão.

Site: ${SITE_URL}
${socialLinks.map(l => `${l.name}: ${l.href}`).join("\n")}
Idioma: português do Brasil (o painel também tem inglês)
Funciona em: navegador do computador e do celular; pode ser instalado na tela inicial (Android e iPhone)

## O que faz

- Link de agendamento e QR code: o cliente escolhe o serviço, o profissional e o horário livre, e informa nome e telefone. Dá para pôr na bio do Instagram, no WhatsApp Business e no Perfil da Empresa no Google.
- Sinal por Pix nos planos pagos: quem agenda pelo link paga uma parte do valor direto na chave Pix do negócio (QR code e copia e cola com o valor certo). Sem pagar no prazo, o horário volta a ficar livre. O dinheiro não passa pelo Punctual e não tem taxa.
- Lembrete no WhatsApp com um toque, com mensagem própria do negócio, e o cliente remarca ou cancela sozinho pelo link.
- Agenda da equipe, clientes e serviços; cliente fixo com vários horários de uma vez.
- Caixa, despesas e lucro; comanda com produtos e estoque.
- Comissão por profissional, com relatório. O profissional vê só a própria agenda e quanto ganhou; o faturamento fica com o dono.
- Planos mensais para os clientes do negócio (ex.: "R$ 120 por mês, até 4 cortes"), cartão fidelidade e lista de clientes sumidos para chamar de volta.
- Cada empresa só enxerga os próprios dados.

## Preços

Preço fixo por mês para a equipe toda, sem cobrança por profissional, sem taxa de adesão e sem fidelidade. Pagamento por Pix, boleto ou cartão.

- Grátis: 1 profissional, ${planLimits.FREE.bookings} agendamentos pelo link por mês, agenda, clientes e link (sem lembrete ou caixa).
${priced.join("\n")}

O Solo inclui lembrete no WhatsApp, caixa, cartão fidelidade e lista de clientes sumidos. Comanda com produtos e estoque, planos mensais para clientes e a escolha do endereço do link começam no Equipe; o relatório de comissão por profissional, no Dupla. Comissão diferente por serviço e produto é do Negócio.

O limite de agendamentos conta só os que o cliente marca pelo link. Os que a equipe marca no painel são ilimitados em todos os planos, inclusive no Grátis.

Toda conta começa no Grátis, sem cartão; não há período de teste nos planos pagos. Quem assina e desiste em até 7 dias recebe o valor de volta. Tabela completa: ${SITE_URL}/precos

## Páginas

- [Início](${SITE_URL}/): o que o ${BRAND} faz, com prints e perguntas frequentes
- [Preços](${SITE_URL}/precos): planos e o que cada um inclui
- [Agenda online grátis](${SITE_URL}/agenda-gratis): o que o plano Grátis inclui e o que fica de fora
- [Calculadora de comissão](${SITE_URL}/ferramentas/comissao): quanto o profissional recebe e quanto sobra para a casa, sem cadastro
- [Para barbearia](${SITE_URL}/barbearia)
- [Para salão de beleza](${SITE_URL}/salao)
- [Para manicure](${SITE_URL}/manicure)
- [Para clínica de estética](${SITE_URL}/estetica)
- [Como usar](${SITE_URL}/docs): manual do painel
- [Criar conta](${SITE_URL}/register)

## Guias

${guideSlugs.map(slug => `- [${guides[slug].title}](${SITE_URL}/guia/${slug}): ${guides[slug].description}`).join("\n")}

## Optional

- [Termos de uso](${SITE_URL}/terms)
- [Política de privacidade](${SITE_URL}/privacy)
`
    return new Response(text, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } })
}
