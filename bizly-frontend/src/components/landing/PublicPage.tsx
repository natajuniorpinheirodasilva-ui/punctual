import type { ReactNode } from "react"
import Footer from "@/components/Footer"
import SiteHeader from "@/components/landing/SiteHeader"

// running text: headings, lists and links inside an article
export const prose = "[&_h2]:mt-12 [&_h2]:font-display [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:text-ink [&_li]:mt-2 [&_ol]:mt-4 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:mt-4 [&_p]:leading-relaxed [&_p_a]:font-medium [&_p_a]:text-link [&_p_a]:underline [&_p_a]:underline-offset-4 [&_li_a]:font-medium [&_li_a]:text-link [&_li_a]:underline [&_li_a]:underline-offset-4 [&_ul]:mt-4 [&_ul]:list-disc [&_ul]:pl-6"

// Frame of a standalone public page in Portuguese: navy title band, content, footer.
export default function PublicPage({ title, description, action, children }: {
    title: string
    description: string
    action?: ReactNode
    children: ReactNode
}) {
    return (
        <div lang="pt-BR" className="flex min-h-screen flex-col bg-background text-foreground">
            <SiteHeader />
            <main className="flex-1">
                <header className="on-navy plans-band">
                    <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
                        <h1 className="max-w-3xl text-balance font-display text-4xl font-extrabold tracking-tight sm:text-6xl">{title}</h1>
                        <p className="mt-5 max-w-2xl text-lg leading-relaxed text-foreground-muted">{description}</p>
                        {action}
                    </div>
                </header>
                {children}
            </main>
            <Footer />
        </div>
    )
}

export function FaqList({ faqs }: { faqs: readonly { q: string; a: string }[] }) {
    return (
        <dl className="mt-6 divide-y divide-border border-y border-border">
            {faqs.map(f => (
                <div key={f.q} className="py-5">
                    <dt className="font-semibold">{f.q}</dt>
                    <dd className="mt-2 leading-relaxed text-foreground-muted">{f.a}</dd>
                </div>
            ))}
        </dl>
    )
}
