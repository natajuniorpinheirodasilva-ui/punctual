import type { Metadata } from "next"
import { getLocale } from "next-intl/server"
import { BRAND } from "@/lib/brand"
import { SITE_URL } from "@/lib/site"
import { socialLinks } from "@/lib/social"

// Metadata of a public page. A page that sets `openGraph` replaces the parent's whole object, image included,
// so every page goes through here to keep the preview picture.
export async function pageMetadata({ title, description, path, absolute = false, type = "website" }: {
    title: string
    description: string
    path: string
    absolute?: boolean // title as is, without "| Punctual"
    type?: "website" | "article"
}): Promise<Metadata> {
    return {
        title: absolute ? { absolute: title } : title,
        description,
        alternates: { canonical: path },
        openGraph: {
            type,
            title,
            description,
            url: path,
            siteName: BRAND,
            locale: (await getLocale()) === "pt-BR" ? "pt_BR" : "en_US",
            images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: title }],
        },
    }
}

// Who publishes the site, for search engines. Referenced by @id from the other structured data.
export const organizationLd = {
    "@type": "Organization",
    "@id": `${SITE_URL}/#organization`,
    name: BRAND,
    url: SITE_URL,
    logo: `${SITE_URL}/pwa/icon-512.png`,
    description: "Agenda online para barbearia, salão de beleza, manicure e estética",
    sameAs: socialLinks.map(l => l.href),
}

export function faqLd(faqs: readonly { q: string; a: string }[]) {
    return {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map(f => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
    }
}

// crumbs: the pages above and the page itself, in order (the home page is added here)
export function breadcrumbLd(crumbs: { name: string; path: string }[]) {
    return {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [{ name: BRAND, path: "" }, ...crumbs].map((c, i) => ({
            "@type": "ListItem", position: i + 1, name: c.name, item: `${SITE_URL}${c.path}`,
        })),
    }
}
