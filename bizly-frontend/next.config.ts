import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

// The Go API, reached through this site's origin so the HttpOnly session cookie stays first-party.
// API_URL is read on the server; NEXT_PUBLIC_API_URL is the older name, still accepted.
const apiUrl = process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8080";

// Content-Security-Policy for every page. Next injects inline bootstrap scripts, so script-src keeps
// 'unsafe-inline' (nonces would force every page dynamic); the rest still blocks third-party loads,
// plugins, <base> hijacking and foreign form posts. Dev needs eval and the HMR websocket.
const dev = process.env.NODE_ENV !== "production";
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self'${dev ? " ws: wss:" : ""}`,
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  async headers() {
    // private or one-off pages: links may point here, but they never belong in search results
    const noindex = ["/dashboard/:path*", "/a/:path*", "/invite/:path*", "/reset/:path*", "/login", "/passwordreset", "/paused"].map(source => ({
      source,
      headers: [{ key: "X-Robots-Tag", value: "noindex" }],
    }));
    return [
      // every page: no framing by other sites (clickjacking on the dashboard), no MIME sniffing, and links out
      // don't carry the path (it may hold a token, e.g. /a/{token})
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Content-Security-Policy", value: csp },
        ],
      },
      ...noindex,
      {
        // the service worker must always be fetched fresh, and may only load from this site
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
  async rewrites() {
    return {
      // /admin shows the internal admin page only when src/proxy.ts confirmed an admin (it always sets this
      // header); a rewrite here stays inside the server, unlike a proxy.ts rewrite behind -H 127.0.0.1
      beforeFiles: [
        {
          source: "/admin",
          has: [{ type: "header", key: "x-bizly-admin-page", value: "1" }],
          destination: "/admin-area",
        },
      ],
      afterFiles: [{ source: "/api/:path*", destination: `${apiUrl}/api/:path*` }],
      fallback: [],
    };
  },
};

export default withNextIntl(nextConfig);
