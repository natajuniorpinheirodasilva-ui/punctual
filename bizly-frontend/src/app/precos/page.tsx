import type { Metadata } from "next"
import { getFormatter, getTranslations } from "next-intl/server"
import SiteHeader from "@/components/landing/SiteHeader"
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

const faqs = ["card", "trialEnd", "quota"] as const

export default async function PricingPage() {
    const t = await getTranslations("pricing")
    const tl = await getTranslations("landing")
    const plans = await getPlans()
    return (
        <div className="flex min-h-screen flex-col bg-background text-foreground">
            <SiteHeader />
            <main className="flex-1">
                <div className="mx-auto max-w-6xl px-4 pt-16 sm:px-6">
                    <h1 className="font-display text-4xl font-extrabold tracking-tight text-ink sm:text-5xl">{t("title", { brand: BRAND })}</h1>
                    <p className="mt-4 max-w-2xl text-lg text-foreground-muted">{t("subtitle")}</p>
                </div>
                <PlansSection plans={plans} />
                <section className="mx-auto max-w-3xl px-4 py-20 sm:px-6">
                    <h2 className="font-display text-2xl font-bold text-ink">{tl("faq.title")}</h2>
                    <dl className="mt-6 divide-y divide-border border-y border-border">
                        {faqs.map(q => (
                            <div key={q} className="py-5">
                                <dt className="font-semibold">{tl(`faq.items.${q}.q`)}</dt>
                                <dd className="mt-2 leading-relaxed text-foreground-muted">{tl(`faq.items.${q}.a`)}</dd>
                            </div>
                        ))}
                    </dl>
                </section>
            </main>
            <Footer />
        </div>
    )
}
