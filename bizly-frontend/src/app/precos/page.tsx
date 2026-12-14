import type { Metadata } from "next"
import { getFormatter, getTranslations } from "next-intl/server"
import SiteHeader from "@/components/landing/SiteHeader"
import PlanComparison from "@/components/landing/PlanComparison"
import PlansSection from "@/components/landing/PlansSection"
import Footer from "@/components/Footer"
import { BRAND } from "@/lib/brand"
import { getPlans } from "@/lib/serverApi"

// the cheapest plan, formatted, for the title ("from R$ 49,90")
async function fromPrice() {
    const format = await getFormatter()
    const prices = (await getPlans()).flatMap(p => p.price ? [p.price] : [])
    if (prices.length === 0) return null
    const min = prices.reduce((a, b) => (b.base < a.base ? b : a))
    return format.number(min.base, { style: "currency", currency: min.currency })
}

export async function generateMetadata(): Promise<Metadata> {
    const t = await getTranslations("pricing")
    const from = await fromPrice()
    const title = from ? t("metaTitleFrom", { brand: BRAND, price: from }) : t("metaTitle", { brand: BRAND })
    return {
        title: { absolute: title },
        description: t("metaDescription"),
        alternates: { canonical: "/precos" },
        openGraph: { title, description: t("metaDescription") },
    }
}

// the first ones live in "pricing", the rest are shared with the landing
const ownFaqs = ["fees", "pay", "change", "cancel"] as const
const sharedFaqs = ["card", "trialEnd", "quota"] as const

export default async function PricingPage() {
    const t = await getTranslations("pricing")
    const tl = await getTranslations("landing")
    const plans = await getPlans()
    const faqs = [
        ...ownFaqs.map(k => ({ q: t(`faq.${k}.q`), a: t(`faq.${k}.a`) })),
        ...sharedFaqs.map(k => ({ q: tl(`faq.items.${k}.q`), a: tl(`faq.items.${k}.a`) })),
    ]
    const jsonLd = {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map(item => ({ "@type": "Question", name: item.q, acceptedAnswer: { "@type": "Answer", text: item.a } })),
    }
    return (
        <div className="flex min-h-screen flex-col bg-background text-foreground">
            {/* "<" escaped so text from the translations can never close the script tag */}
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
            <SiteHeader />
            <main className="flex-1">
                <PlansSection plans={plans} fullPage />
                <PlanComparison plans={plans} />
                <section className="border-t border-border bg-surface">
                    <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[1fr_2fr] lg:py-20">
                        <h2 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">{tl("faq.title")}</h2>
                        <dl className="divide-y divide-border border-y border-border">
                            {faqs.map(item => (
                                <div key={item.q} className="py-5">
                                    <dt className="font-semibold">{item.q}</dt>
                                    <dd className="mt-2 max-w-[40rem] leading-relaxed text-foreground-muted">{item.a}</dd>
                                </div>
                            ))}
                        </dl>
                    </div>
                </section>
            </main>
            <Footer />
        </div>
    )
}
