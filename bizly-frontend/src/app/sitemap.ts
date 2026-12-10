import type { MetadataRoute } from "next"
import { SITE_URL } from "@/lib/site"

export default function sitemap(): MetadataRoute.Sitemap {
    return [
        { url: `${SITE_URL}/`, changeFrequency: "weekly", priority: 1 },
        ...["/barbearia", "/salao", "/manicure", "/estetica"].map(p => ({ url: `${SITE_URL}${p}`, changeFrequency: "monthly" as const, priority: 0.9 })),
        { url: `${SITE_URL}/precos`, changeFrequency: "monthly", priority: 0.8 },
        ...["/guia/como-diminuir-faltas", "/guia/mensagem-de-lembrete-whatsapp"].map(p => ({ url: `${SITE_URL}${p}`, changeFrequency: "yearly" as const, priority: 0.6 })),
        { url: `${SITE_URL}/docs`, changeFrequency: "monthly", priority: 0.5 },
        { url: `${SITE_URL}/register`, changeFrequency: "monthly", priority: 0.6 },
        { url: `${SITE_URL}/terms`, changeFrequency: "yearly", priority: 0.2 },
        { url: `${SITE_URL}/privacy`, changeFrequency: "yearly", priority: 0.2 },
        { url: `${SITE_URL}/cookies`, changeFrequency: "yearly", priority: 0.2 },
    ]
}
