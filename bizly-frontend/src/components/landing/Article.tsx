import type { Metadata } from "next"
import Link from "next/link"
import type { ReactNode } from "react"
import JsonLd from "@/components/JsonLd"
import SiteHeader from "@/components/landing/SiteHeader"
import Footer from "@/components/Footer"
import { primaryCta } from "@/components/landing/PlansSection"
import { BRAND } from "@/lib/brand"
import { guides, guideSlugs, type GuideSlug } from "@/lib/guides"
import { breadcrumbLd, organizationLd, pageMetadata } from "@/lib/seo"
import { SITE_URL } from "@/lib/site"

export const guideMetadata = (slug: GuideSlug): Promise<Metadata> =>
    pageMetadata({ ...guides[slug], path: `/guia/${slug}`, absolute: true, type: "article" })

// noon: a plain date must not land on the day before in another time zone
const longDate = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" })

// next: the guides that follow naturally from this one
export default function Article({ slug, next, children }: { slug: GuideSlug; next: GuideSlug[]; children: ReactNode }) {
    const { title, description, published, updated } = guides[slug]
    const path = `/guia/${slug}`
    return (
        <div lang="pt-BR" className="flex min-h-screen flex-col bg-background text-foreground">
            <JsonLd data={{
                "@context": "https://schema.org",
                "@type": "Article",
                headline: title,
                description,
                datePublished: published,
                dateModified: updated,
                inLanguage: "pt-BR",
                mainEntityOfPage: `${SITE_URL}${path}`,
                image: `${SITE_URL}/opengraph-image`,
                author: organizationLd,
                publisher: organizationLd,
            }} />
            <JsonLd data={breadcrumbLd([{ name: "Guias", path: "/guia" }, { name: title, path }])} />
            <SiteHeader />
            <main className="flex-1">
                <header className="on-navy plans-band">
                    <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6 sm:py-20">
                        <Link href="/guia" className="text-sm font-semibold text-link underline-offset-4 hover:underline">Guias</Link>
                        <h1 className="mt-3 text-balance font-display text-4xl font-extrabold tracking-tight sm:text-5xl">{title}</h1>
                        <p className="mt-5 text-lg leading-relaxed text-foreground-muted">{description}</p>
                        <p className="mt-5 text-sm text-foreground-muted">Atualizado em <time dateTime={updated}>{longDate(updated)}</time></p>
                    </div>
                </header>
                <article className="mx-auto max-w-2xl px-4 pb-16 pt-8 sm:px-6 [&_h2]:mt-12 [&_h2]:font-display [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:text-ink [&_li]:mt-2 [&_ol]:mt-4 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:mt-4 [&_p]:leading-relaxed [&_p_a]:font-medium [&_p_a]:text-link [&_p_a]:underline [&_p_a]:underline-offset-4 [&_li_a]:font-medium [&_li_a]:text-link [&_li_a]:underline [&_li_a]:underline-offset-4 [&_ul]:mt-4 [&_ul]:list-disc [&_ul]:pl-6">
                    {children}
                </article>

                <div className="mx-auto max-w-2xl px-4 pb-20 sm:px-6">
                    <div className="rounded-sm bg-[#1c3faa] p-6 text-white sm:p-8">
                        <p className="font-display text-2xl font-bold">Quer que isso aconteça sozinho?</p>
                        <p className="mt-3 leading-relaxed text-white/90">No {BRAND}, o cliente marca pelo link, recebe o lembrete no WhatsApp na véspera e remarca sozinho se não puder ir. Agenda, caixa e comissão ficam no mesmo lugar.</p>
                        <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-4">
                            <Link href="/register" className="inline-flex rounded-sm bg-white px-6 py-3.5 font-semibold text-[#1c3faa] transition-colors hover:bg-[#e8edf9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">Testar 30 dias grátis</Link>
                            <Link href="/precos" className="font-semibold underline underline-offset-4">Ver os preços</Link>
                        </div>
                    </div>
                    <nav aria-labelledby="read-next" className="mt-14">
                        <h2 id="read-next" className="font-display text-2xl font-bold text-ink">Leia também</h2>
                        <GuideList slugs={next} />
                    </nav>
                </div>
            </main>
            <Footer />
        </div>
    )
}

function GuideList({ slugs }: { slugs: readonly GuideSlug[] }) {
    return (
        <ul className="mt-4 divide-y divide-border border-y border-border">
            {slugs.map(slug => (
                <li key={slug}>
                    <Link href={`/guia/${slug}`} className="group block py-5 focus-visible:outline-2 focus-visible:outline-primary">
                        <span className="block font-display text-xl font-bold text-ink group-hover:text-link">{guides[slug].title}</span>
                        <span className="mt-1 block leading-relaxed text-foreground-muted">{guides[slug].description}</span>
                    </Link>
                </li>
            ))}
        </ul>
    )
}

// /guia: every guide in one list
export function GuideIndex({ title, description }: { title: string; description: string }) {
    return (
        <div lang="pt-BR" className="flex min-h-screen flex-col bg-background text-foreground">
            <JsonLd data={breadcrumbLd([{ name: "Guias", path: "/guia" }])} />
            <SiteHeader />
            <main className="flex-1">
                <header className="on-navy plans-band">
                    <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6 sm:py-20">
                        <h1 className="text-balance font-display text-4xl font-extrabold tracking-tight sm:text-6xl">{title}</h1>
                        <p className="mt-5 text-lg leading-relaxed text-foreground-muted">{description}</p>
                    </div>
                </header>
                <div className="mx-auto max-w-3xl px-4 pb-20 pt-10 sm:px-6">
                    <GuideList slugs={guideSlugs} />
                    <Link href="/register" className={`mt-10 ${primaryCta}`}>Testar o {BRAND} por 30 dias grátis</Link>
                </div>
            </main>
            <Footer />
        </div>
    )
}
