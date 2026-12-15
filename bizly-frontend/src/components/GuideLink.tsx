import { ExternalLink } from "lucide-react"
import { useTranslations } from "next-intl"

const pages = {
    commission: "/ferramentas/comissao",
    monthlyPlan: "/guia/plano-mensal-para-barbearia",
    bookingLink: "/guia/link-de-agendamento-instagram-whatsapp",
} as const

// A public tool or guide, offered in the panel right where its question comes up. New tab: nothing typed is lost.
export default function GuideLink({ page }: { page: keyof typeof pages }) {
    const t = useTranslations("common.guideLinks")
    return (
        <a href={pages[page]} target="_blank" className="inline-flex items-center gap-1.5 text-sm font-medium text-link hover:underline">
            {t(page)}<ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        </a>
    )
}
