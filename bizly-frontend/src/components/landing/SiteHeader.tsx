import { BRAND } from "@/lib/brand"
import Link from "next/link"
import { ChevronDown } from "lucide-react"
import { cookies } from "next/headers"
import { getTranslations } from "next-intl/server"
import ThemeToggle from "@/components/ThemeToggle"
import Logo from "@/components/Logo"
import SiteMenu from "@/components/landing/SiteMenu"
import { guideLinks, nicheLinks } from "@/lib/siteLinks"

// Public pages header: section links with two drop-down groups on wider screens, one menu button on phones.
// Navy on every public page, joining the hero and the pricing band below it.
// Logged-in visitors never see it on "/" (proxy.ts sends them to the dashboard); on the guides and tools they get a
// way back to the panel instead of log in and sign up.
export default async function SiteHeader() {
    const t = await getTranslations("landing.header")
    const tl = await getTranslations("footer.links")
    const loggedIn = (await cookies()).has("bizly_session")
    const niches = nicheLinks.map(l => ({ href: l.href, label: tl(l.id) }))
    const guides = guideLinks.map(l => ({ href: l.href, label: tl(l.id) }))

    return (
        <header className="on-navy sticky top-0 z-30 border-b border-border bg-background">
            <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
                <Link href="/" aria-label={BRAND} className="rounded text-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary">
                    <Logo className="text-white!" />
                </Link>

                <nav aria-label={t("menu")} className="hidden items-center gap-5 text-sm text-foreground-muted md:flex lg:gap-7">
                    <NavMenu label={t("who")} links={niches} />
                    <Link href="/#recursos" className={navLink}>{t("features")}</Link>
                    <Link href="/precos" className={navLink}>{t("pricing")}</Link>
                    <NavMenu label={t("guides")} links={guides} />
                    <Link href="/#perguntas" className={navLink}>{t("faq")}</Link>
                </nav>

                <div className="flex items-center gap-2 sm:gap-3">
                    <span className="hidden md:inline-flex"><ThemeToggle /></span>
                    {!loggedIn && <Link href="/login" className="hidden rounded-lg px-2 py-2 text-sm font-semibold text-foreground hover:text-link focus-visible:outline-2 focus-visible:outline-primary md:inline-block">
                        {t("login")}
                    </Link>}
                    <Link href={loggedIn ? "/dashboard" : "/register"} className="rounded-sm bg-white px-3.5 py-2 text-sm font-semibold text-[#1c3faa] transition-colors hover:bg-[#e8edf9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
                        {t(loggedIn ? "panel" : "start")}
                    </Link>
                    <div className="md:hidden">
                    <SiteMenu
                        openLabel={t("menu")}
                        closeLabel={t("menuClose")}
                        groups={[{ label: t("who"), links: niches }, { label: t("guides"), links: guides }]}
                        links={[{ href: "/#recursos", label: t("features") }, { href: "/precos", label: t("pricing") }, { href: "/#perguntas", label: t("faq") }]}
                        login={loggedIn ? { href: "/dashboard", label: t("panel") } : { href: "/login", label: t("login") }}
                        footer={<ThemeToggle />}
                    />
                    </div>
                </div>
            </div>
        </header>
    )
}

const navLink = "underline-offset-8 decoration-2 decoration-link transition-colors hover:text-foreground hover:underline"

// a header link group that opens on hover or keyboard focus (no JS: works in this server component)
function NavMenu({ label, links }: { label: string; links: { href: string; label: string }[] }) {
    return (
        <div className="group relative">
            <button type="button" aria-haspopup="true" className="flex items-center gap-1 transition-colors hover:text-foreground group-focus-within:text-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary">
                {label}
                <ChevronDown className="h-3.5 w-3.5 transition-transform group-hover:rotate-180 group-focus-within:rotate-180" aria-hidden="true" />
            </button>
            {/* pt-3 bridges the gap so the pointer can travel from the label to the list */}
            <div className="invisible absolute left-1/2 top-full z-40 -translate-x-1/2 pt-3 opacity-0 transition-opacity group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100">
                <ul className="min-w-56 border border-border bg-surface py-2 shadow-[0_20px_40px_-24px_rgba(27,31,42,0.45)]">
                    {links.map(l => (
                        <li key={l.href}>
                            <Link href={l.href} className="block px-4 py-2 text-foreground transition-colors hover:bg-primary-light hover:text-link focus-visible:bg-primary-light focus-visible:text-link focus-visible:outline-none">
                                {l.label}
                            </Link>
                        </li>
                    ))}
                </ul>
            </div>
        </div>
    )
}
