import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"
import { serverGet } from "@/lib/serverApi"

type PublicPage = {
    company: { name: string; phone: string | null; address: string | null }
    currency: string
    services: { name: string; price: number; duration: number }[]
    moved?: { slug: string }
}

const load = (slug: string) => serverGet<PublicPage>(`/api/v1/public/booking/${encodeURIComponent(slug)}`)

// Each business's booking page is its own search result: "<business>: book online".
export async function generateMetadata({ params }: LayoutProps<"/book/[slug]">): Promise<Metadata> {
    const { slug } = await params
    const t = await getTranslations("bookingSeo")
    const page = await load(slug)
    if (!page) return { robots: { index: false } }
    if (page.moved) return { alternates: { canonical: `/book/${page.moved.slug}` }, robots: { index: false } }
    const name = page.company.name
    const services = page.services.slice(0, 4).map(s => s.name).join(", ") || t("servicesFallback")
    return {
        // absolute: the business name leads, not "| Punctual"
        title: { absolute: t("title", { name }) },
        description: t("description", { name, services }),
        alternates: { canonical: `/book/${slug}` },
        openGraph: { title: t("title", { name }), description: t("description", { name, services }) },
    }
}

export default async function BookLayout({ children, params }: LayoutProps<"/book/[slug]">) {
    const { slug } = await params
    const page = await load(slug)
    // local business data: name, contact and the service menu with prices
    const jsonLd = page && !page.moved ? {
        "@context": "https://schema.org",
        "@type": "LocalBusiness",
        name: page.company.name,
        ...(page.company.phone ? { telephone: page.company.phone } : {}),
        ...(page.company.address ? { address: page.company.address } : {}),
        makesOffer: page.services.map(s => ({
            "@type": "Offer",
            itemOffered: { "@type": "Service", name: s.name },
            price: s.price,
            priceCurrency: page.currency,
        })),
    } : null
    return (
        <>
            {jsonLd && (
                // "<" escaped so a business name can never close the script tag
                <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
            )}
            {children}
        </>
    )
}
