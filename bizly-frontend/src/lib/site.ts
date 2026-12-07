// Public address of the site, for canonical links, the sitemap and share previews.
// SITE_URL wins (set it to the real domain); on Vercel the production URL is filled in automatically.
export const SITE_URL = (
    process.env.SITE_URL
    || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "")
    || "http://localhost:3000"
).replace(/\/$/, "")
