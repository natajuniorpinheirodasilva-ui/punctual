import type { MetadataRoute } from "next"
import { SITE_URL } from "@/lib/site"

// Private pages are kept out with X-Robots-Tag (next.config.ts); here only what bots must not even fetch.
export default function robots(): MetadataRoute.Robots {
    return {
        rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/admin"] },
        sitemap: `${SITE_URL}/sitemap.xml`,
    }
}
