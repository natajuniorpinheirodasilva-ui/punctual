import type { MetadataRoute } from "next"
import { guides, guideSlugs } from "@/lib/guides"
import { SITE_URL } from "@/lib/site"

// lastModified: change the date only when the page's text really changes, or search engines stop trusting it.
// (Google ignores priority and changeFrequency, so they are left out.)
const pages: [path: string, lastModified: string][] = [
    ["/", "2026-12-15"],
    ["/barbearia", "2026-12-15"],
    ["/salao", "2026-12-15"],
    ["/manicure", "2026-12-15"],
    ["/estetica", "2026-12-15"],
    ["/precos", "2026-12-15"],
    ["/agenda-gratis", "2026-12-15"],
    ["/ferramentas/comissao", "2026-12-15"],
    ["/guia", "2026-12-15"],
    ...guideSlugs.map((slug): [string, string] => [`/guia/${slug}`, guides[slug].updated]),
    ["/docs", "2026-12-15"],
    ["/register", "2026-12-14"],
    ["/terms", "2026-12-14"],
    ["/privacy", "2026-12-15"],
    ["/cookies", "2026-12-14"],
]

export default function sitemap(): MetadataRoute.Sitemap {
    return pages.map(([path, lastModified]) => ({ url: `${SITE_URL}${path}`, lastModified }))
}
