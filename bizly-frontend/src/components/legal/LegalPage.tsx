import { getTranslations } from "next-intl/server"
import SiteHeader from "@/components/landing/SiteHeader"
import Footer from "@/components/Footer"
import { pageMetadata } from "@/lib/seo"
import { provider, supportEmail } from "@/lib/support"

export async function legalMetadata(doc: "terms" | "privacy" | "cookies") {
    const t = await getTranslations(`legal.${doc}`)
    return pageMetadata({ title: t("title"), description: t("metaDescription"), path: `/${doc}` })
}

type Section = { h: string; p: string[] }

// Terms, privacy and cookies: the text lives in messages/*.json (legal.terms, legal.privacy, legal.cookies).
// {contact} is SUPPORT_CONTACT (server env) or the support e-mail.
export default async function LegalPage({ doc }: { doc: "terms" | "privacy" | "cookies" }) {
    const t = await getTranslations(`legal.${doc}`)
    const tLegal = await getTranslations("legal")
    const contact = process.env.SUPPORT_CONTACT || supportEmail || tLegal("contactFallback")
    const fill = (s: string) => s.replaceAll("{contact}", contact)
    const sections = t.raw("sections") as Section[]

    return (
        <div className="flex min-h-screen flex-col bg-background text-foreground">
            <SiteHeader />
            <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-14 sm:px-6">
                <h1 className="font-display text-4xl font-bold tracking-tight text-ink">{t("title")}</h1>
                <p className="mt-3 text-sm text-foreground-muted">{tLegal("updated")}</p>
                {provider && <p className="mt-1 text-sm text-foreground-muted">{tLegal("provider", { provider, contact })}</p>}
                <p className="mt-6 leading-relaxed text-foreground-muted">{t("intro", { contact })}</p>
                {sections.map((s, i) => (
                    <section key={i} className="mt-10">
                        <h2 className="font-display text-xl font-bold text-foreground">{i + 1}. {s.h}</h2>
                        {s.p.map((para, j) => (
                            <p key={j} className="mt-3 max-w-[70ch] leading-relaxed text-foreground-muted">{fill(para)}</p>
                        ))}
                    </section>
                ))}
            </main>
            <Footer />
        </div>
    )
}
