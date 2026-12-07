// Public address of the site, for canonical links, the sitemap and share previews.
// SITE_URL wins (set it to the real domain); Netlify (URL) and Vercel fill in their own address otherwise.
export const SITE_URL = (
    process.env.SITE_URL
    || process.env.URL
    || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "")
    || "http://localhost:3000"
).replace(/\/$/, "")
