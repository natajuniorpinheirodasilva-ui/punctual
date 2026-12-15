import Link from "next/link"
import { useTranslations } from "next-intl"
import LocaleSwitcher from "@/components/LocaleSwitcher"
import { provider, supportEmail, supportLink } from "@/lib/support"
import { socialLinks } from "@/lib/social"
import { guideLinks, nicheLinks } from "@/lib/siteLinks"

const footerLinks = [...nicheLinks, { id: "pricing", href: "/precos" }, { id: "freePlan", href: "/agenda-gratis" }, ...guideLinks] as const

export default function Footer() {
    const t = useTranslations("footer")
    const support = supportLink(t("supportMessage"))

    return (
        <footer className="on-navy bg-background">
            {/* links to the trade pages, pricing and guides: help visitors and search engines find them */}
            <nav aria-label={t("linksLabel")} className="mx-auto flex max-w-6xl flex-wrap gap-x-5 gap-y-2 px-4 pt-6 text-sm text-foreground-muted sm:px-6">
                {footerLinks.map(l => (
                    <Link key={l.href} href={l.href} className="underline-offset-4 transition-colors hover:text-foreground hover:underline">{t(`links.${l.id}`)}</Link>
                ))}
            </nav>
            <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-6 text-sm text-foreground-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
                <div className="space-y-1">
                    <p>{t("rights", { year: new Date().getFullYear() })}</p>
                    {provider && <p className="text-xs break-words">{provider}{supportEmail && <><br />{supportEmail}</>}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-5">
                    <Link href="/docs" className="underline-offset-4 transition-colors hover:text-foreground hover:underline">{t("help")}</Link>
                    <Link href="/terms" className="underline-offset-4 transition-colors hover:text-foreground hover:underline">{t("terms")}</Link>
                    <Link href="/privacy" className="underline-offset-4 transition-colors hover:text-foreground hover:underline">{t("privacy")}</Link>
                    <Link href="/cookies" className="underline-offset-4 transition-colors hover:text-foreground hover:underline">{t("cookies")}</Link>
                    {support && <a href={support} target="_blank" rel="noopener noreferrer" className="underline-offset-4 transition-colors hover:text-foreground hover:underline">{t("support")}</a>}
                    {socialLinks.map(l => (
                        <a key={l.href} href={l.href} target="_blank" rel="me noopener noreferrer" className="underline-offset-4 transition-colors hover:text-foreground hover:underline">{l.name}</a>
                    ))}
                    <LocaleSwitcher />
                </div>
            </div>
        </footer>
    )
}
