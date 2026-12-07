import Link from "next/link"
import { useTranslations } from "next-intl"
import LocaleSwitcher from "@/components/LocaleSwitcher"
import { supportWhatsApp } from "@/lib/support"

const footerLinks = [
    { id: "barbershop", href: "/barbearia" },
    { id: "salon", href: "/salao" },
    { id: "nails", href: "/manicure" },
    { id: "esthetics", href: "/estetica" },
    { id: "pricing", href: "/precos" },
    { id: "noShows", href: "/guia/como-diminuir-faltas" },
    { id: "reminder", href: "/guia/mensagem-de-lembrete-whatsapp" },
] as const

export default function Footer() {
    const t = useTranslations("footer")
    const support = supportWhatsApp(t("supportMessage"))

    return (
        <footer className="border-t border-border">
            {/* links to the trade pages, pricing and guides: help visitors and search engines find them */}
            <nav aria-label={t("linksLabel")} className="mx-auto flex max-w-6xl flex-wrap gap-x-5 gap-y-2 px-4 pt-6 text-sm text-foreground-muted sm:px-6">
                {footerLinks.map(l => (
                    <Link key={l.href} href={l.href} className="underline-offset-4 transition-colors hover:text-foreground hover:underline">{t(`links.${l.id}`)}</Link>
                ))}
            </nav>
            <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-6 text-sm text-foreground-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
                <p>{t("rights", { year: new Date().getFullYear() })}</p>
                <div className="flex flex-wrap items-center gap-5">
                    <Link href="/terms" className="underline-offset-4 transition-colors hover:text-foreground hover:underline">{t("terms")}</Link>
                    <Link href="/privacy" className="underline-offset-4 transition-colors hover:text-foreground hover:underline">{t("privacy")}</Link>
                    {support && <a href={support} target="_blank" rel="noopener noreferrer" className="underline-offset-4 transition-colors hover:text-foreground hover:underline">{t("support")}</a>}
                    <LocaleSwitcher />
                </div>
            </div>
        </footer>
    )
}
