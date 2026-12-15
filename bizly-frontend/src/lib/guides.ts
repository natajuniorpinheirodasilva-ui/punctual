// Every guide, newest first. The /guia index, the sitemap and the "read next" links come from here; the text lives
// in src/app/guia/<slug>/page.tsx. Portuguese only: they answer searches by Brazilian business owners.
// updated: change it only when the text really changes.
export const guides = {
    "como-escolher-sistema-para-barbearia": {
        title: "Como escolher um sistema para barbearia: o que olhar antes",
        description: "O que testar, quanto custa de verdade conforme a equipe cresce, o que perguntar antes de assinar e quando o caderno ainda resolve.",
        published: "2026-12-15", updated: "2026-12-15",
    },
    "comissao-de-barbeiro": {
        title: "Comissão de barbeiro: como calcular e acertar sem briga",
        description: "Como definir o percentual, o que descontar antes, o que fazer com produtos, descontos e planos mensais, com exemplos de conta prontos.",
        published: "2026-12-14", updated: "2026-12-15",
    },
    "plano-mensal-para-barbearia": {
        title: "Plano mensal para barbearia: como montar e quanto cobrar",
        description: "Passo a passo para criar um clube de assinatura de corte e barba: conta do preço, regras de uso, comissão da equipe e erros comuns.",
        published: "2026-12-14", updated: "2026-12-14",
    },
    "link-de-agendamento-instagram-whatsapp": {
        title: "Link de agendamento no Instagram, WhatsApp e Google: como colocar",
        description: "Onde colocar o link para o cliente marcar horário sozinho: bio do Instagram, WhatsApp Business, Perfil da Empresa no Google e QR code no balcão.",
        published: "2026-12-14", updated: "2026-12-14",
    },
    "como-diminuir-faltas": {
        title: "Como diminuir as faltas de clientes na barbearia e no salão",
        description: "Sete jeitos práticos de reduzir clientes que marcam e não aparecem, e como calcular quanto isso custa por mês.",
        published: "2026-12-07", updated: "2026-12-14",
    },
    "mensagem-de-lembrete-whatsapp": {
        title: "Mensagem de lembrete de horário para WhatsApp: modelos prontos",
        description: "Modelos de mensagem para lembrar clientes do horário marcado, confirmar presença e remarcar, para barbearia, salão, manicure e estética.",
        published: "2026-12-07", updated: "2026-12-14",
    },
} as const

export type GuideSlug = keyof typeof guides
export const guideSlugs = Object.keys(guides) as GuideSlug[]
