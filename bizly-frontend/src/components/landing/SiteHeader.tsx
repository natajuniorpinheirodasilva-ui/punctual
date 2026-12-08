import { BRAND } from "@/lib/brand"
import Link from "next/link"
import { useTranslations } from "next-intl"
import ThemeToggle from "@/components/ThemeToggle"
import Logo from "@/components/Logo"
import SiteMenu from "@/components/landing/SiteMenu"
import { guideLinks, nicheLinks } from "@/lib/siteLinks"

// Public pages header: logo, the trial button and one menu with everything else.
// Logged-in visitors never see it on "/": proxy.ts sends them to the dashboard.
export default function SiteHeader() {
    const t = useTranslations("landing.header")
    const tl = useTranslations("footer.links")
    const niches = nicheLinks.map(l => ({ href: l.href, label: tl(l.id) }))
    const guides = guideLinks.map(l => ({ href: l.href, label: tl(l.id) }))

    return (
        <header className="sticky top-0 z-30 border-b border-border/70 bg-background/90 backdrop-blur supports-backdrop-filter:bg-background/75">
            <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
                <Link href="/" aria-label={BRAND} className="rounded text-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary">
                    <Logo />
                </Link>

                <div className="flex items-center gap-2 sm:gap-3">
                    <Link href="/register" className="rounded-sm bg-primary px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
                        {t("start")}
                    </Link>
                    <SiteMenu
                        openLabel={t("menu")}
                        closeLabel={t("menuClose")}
                        groups={[{ label: t("who"), links: niches }, { label: t("guides"), links: guides }]}
                        links={[{ href: "/#recursos", label: t("features") }, { href: "/precos", label: t("pricing") }, { href: "/#perguntas", label: t("faq") }]}
                        login={{ href: "/login", label: t("login") }}
                        footer={<ThemeToggle />}
                    />
                </div>
            </div>
        </header>
    )
}
