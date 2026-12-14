import Link from "next/link"
import type { ReactNode } from "react"
import SiteHeader from "@/components/landing/SiteHeader"
import Footer from "@/components/Footer"
import { primaryCta } from "@/components/landing/PlansSection"
import { BRAND } from "@/lib/brand"
import { SITE_URL } from "@/lib/site"

// Guides are written in Portuguese only: they target searches by Brazilian business owners.
export default function Article({ path, title, description, published, children }: {
    path: string
    title: string
    description: string
    published: string
    children: ReactNode
}) {
    const jsonLd = {
        "@context": "https://schema.org",
        "@type": "Article",
        headline: title,
        description,
        datePublished: published,
        inLanguage: "pt-BR",
        mainEntityOfPage: `${SITE_URL}${path}`,
        publisher: { "@type": "Organization", name: BRAND, url: SITE_URL },
    }
    return (
        <div lang="pt-BR" className="flex min-h-screen flex-col bg-background text-foreground">
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
            <SiteHeader />
            <main className="flex-1">
                <header className="on-navy plans-band">
                    <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6 sm:py-20">
                        <h1 className="text-balance font-display text-4xl font-extrabold tracking-tight sm:text-5xl">{title}</h1>
                        <p className="mt-5 text-lg leading-relaxed text-foreground-muted">{description}</p>
                    </div>
                </header>
                <article className="mx-auto max-w-2xl px-4 pb-16 pt-8 sm:px-6 [&_h2]:mt-12 [&_h2]:font-display [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:text-ink [&_li]:mt-2 [&_ol]:mt-4 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:mt-4 [&_p]:leading-relaxed [&_ul]:mt-4 [&_ul]:list-disc [&_ul]:pl-6">
                    {children}
                    <div className="mt-14 border-l-2 border-primary bg-surface p-6 sm:p-8">
                        <p className="!mt-0 font-display text-xl font-bold text-ink">Quer que isso aconteça sozinho?</p>
                        <p>No {BRAND}, o cliente marca pelo link, recebe o lembrete no WhatsApp na véspera e remarca sozinho se não puder ir. Veja na calculadora quanto as faltas custam para você.</p>
                        <div className="mt-6 flex flex-wrap items-center gap-4">
                            <Link href="/register" className={primaryCta}>Testar 30 dias grátis</Link>
                            <Link href="/" className="font-semibold text-link hover:underline">Ver a calculadora de faltas</Link>
                        </div>
                    </div>
                </article>
            </main>
            <Footer />
        </div>
    )
}
