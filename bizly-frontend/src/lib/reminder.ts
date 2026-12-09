// A business's own reminder message: {tokens} replaced by the appointment's details. Portuguese and English
// names both work, so a template survives a language switch.
export type ReminderValues = { name: string; day: string; time: string; company: string; service: string; staff: string; link: string }

const TOKENS: Record<string, keyof ReminderValues> = {
    nome: "name", name: "name",
    dia: "day", day: "day",
    hora: "time", time: "time",
    empresa: "company", negocio: "company", company: "company", business: "company",
    servico: "service", "serviço": "service", service: "service",
    profissional: "staff", staff: "staff",
    link: "link",
}

// the tokens offered in the editor, in the panel's language
export const reminderTokens = (locale: string) =>
    locale.startsWith("pt") ? ["nome", "dia", "hora", "empresa", "servico", "profissional", "link"] : ["name", "day", "time", "company", "service", "staff", "link"]

export function fillReminder(template: string, v: ReminderValues) {
    return template.replace(/\{([^{}\s]+)\}/g, (whole, token: string) => {
        const key = TOKENS[token.toLowerCase()]
        return key ? v[key] : whole
    })
}
