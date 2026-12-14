import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"
import SiteHeader from "@/components/landing/SiteHeader"
import Footer from "@/components/Footer"
import { pageMetadata } from "@/lib/seo"

type Item = { h: string; p: string; paid?: boolean }
type Section = { id: string; title: string; items: Item[] }

export async function generateMetadata(): Promise<Metadata> {
    const t = await getTranslations("helpDocs")
    return pageMetadata({ title: t("metaTitle"), description: t("metaDescription"), path: "/docs" })
}

// Public help center: what the product does, screen by screen. Text lives in messages/*.json (helpDocs).
export default async function DocsPage() {
    const t = await getTranslations("helpDocs")
    const sections = t.raw("sections") as Section[]

    return (
        <div className="flex min-h-screen flex-col bg-background text-foreground">
            <SiteHeader />
            <div className="mx-auto flex w-full max-w-6xl flex-1 gap-12 px-4 py-14 sm:px-6">
                <nav aria-label={t("toc")} className="sticky top-24 hidden max-h-[calc(100vh-8rem)] w-56 shrink-0 self-start overflow-y-auto lg:block">
                    <p className="text-sm font-semibold text-foreground">{t("toc")}</p>
                    <ul className="mt-3 space-y-1.5 border-l border-border text-sm">
                        {sections.map(s => (
                            <li key={s.id}>
                                <a href={`#${s.id}`} className="-ml-px block border-l border-transparent pl-3 text-foreground-muted hover:border-foreground hover:text-foreground">{s.title}</a>
                            </li>
                        ))}
                    </ul>
                </nav>

                <main className="min-w-0 max-w-3xl flex-1">
                    <h1 className="font-display text-4xl font-bold tracking-tight text-ink">{t("title")}</h1>
                    <p className="mt-4 max-w-[70ch] leading-relaxed text-foreground-muted">{t("intro")}</p>
                    <p className="mt-3 text-sm text-foreground-muted">{t("paidNote")}</p>

                    {/* phones: jump list instead of the side index */}
                    <details className="mt-8 rounded-lg border border-border p-4 lg:hidden">
                        <summary className="cursor-pointer text-sm font-semibold">{t("toc")}</summary>
                        <ul className="mt-3 space-y-2 text-sm">
                            {sections.map(s => <li key={s.id}><a href={`#${s.id}`} className="text-link underline-offset-4 hover:underline">{s.title}</a></li>)}
                        </ul>
                    </details>

                    {sections.map(s => (
                        <section key={s.id} id={s.id} className="mt-14 scroll-mt-24">
                            <h2 className="font-display text-2xl font-bold text-foreground">{s.title}</h2>
                            <dl className="mt-5 space-y-5">
                                {s.items.map(item => (
                                    <div key={item.h}>
                                        <dt className="flex items-center gap-2 font-semibold text-foreground">
                                            {item.h}
                                            {item.paid && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-link">{t("paid")}</span>}
                                        </dt>
                                        <dd className="mt-1 max-w-[70ch] leading-relaxed text-foreground-muted">{item.p}</dd>
                                    </div>
                                ))}
                            </dl>
                        </section>
                    ))}
                </main>
            </div>
            <Footer />
        </div>
    )
}
