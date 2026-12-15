import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

// The API sets this HttpOnly cookie at login. Its presence only decides where to send the visitor;
// whether the session is still valid is checked by the API on every call.
const SESSION_COOKIE = "bizly_session"
// internal route of the platform admin page (src/app/admin-area) and the header that unlocks it; keep in
// sync with next.config.ts and src/app/admin-area/layout.tsx
const ADMIN_PAGE = "/admin-area"
const ADMIN_HEADER = "x-bizly-admin-page"

// Asks the API whether this visitor is a platform admin. The API answers 404 to non-admins,
// 401 admin.step_up_required to admins who still need the 2FA code, 200 after it. Any other 401
// (invalid or expired session) or error counts as "no".
async function isAdmin(request: NextRequest): Promise<boolean> {
    const api = process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8080"
    try {
        const res = await fetch(`${api}/api/v1/admin/overview`, {
            headers: { cookie: request.headers.get("cookie") ?? "" },
            cache: "no-store",
            signal: AbortSignal.timeout(60_000), // a free-tier API may still be waking up
        })
        if (res.status === 200) return true
        if (res.status !== 401) return false
        const body = await res.json().catch(() => null)
        return body?.code === "admin.step_up_required"
    } catch {
        return false
    }
}

// Hosted frontends (Netlify, free-tier kit): /api/* goes to the API on another host with a shared secret, so the
// API can trust the visitor's address we pass in X-Forwarded-For (per-IP limits). Set ORIGIN_SECRET to the API's
// PROXY_SECRET. Without it (local, VPS) this does nothing and next.config.ts rewrites /api/* as usual.
function proxyApi(request: NextRequest): NextResponse | null {
    const secret = process.env.ORIGIN_SECRET
    const api = process.env.API_URL
    if (!secret || !api) return null
    // the host's own record of the visitor (Netlify, then Vercel); never the client-sent X-Forwarded-For
    const ip = request.headers.get("x-nf-client-connection-ip") ?? request.headers.get("x-real-ip") ?? ""
    const headers = new Headers(request.headers)
    // the API host routes by its own name, not ours
    headers.delete("host")
    headers.set("x-origin-secret", secret)
    // only the VPS's Caddy may say which port the visitor used; a value from the visitor is dropped
    headers.delete("x-client-port")
    if (ip) headers.set("x-forwarded-for", ip)
    else headers.delete("x-forwarded-for")
    const url = new URL(request.nextUrl.pathname + request.nextUrl.search, api)
    return NextResponse.rewrite(url, { request: { headers } })
}

export async function proxy(request: NextRequest) {
    if (request.nextUrl.pathname.startsWith("/api/")) {
        return proxyApi(request) ?? NextResponse.next()
    }

    const hasSession = request.cookies.has(SESSION_COOKIE)
    const { pathname } = request.nextUrl

    // The admin page lives at an internal route that next.config.ts maps /admin to only when this header says
    // "1". It is always overwritten here, so a client can't send it. Anyone else finds no /admin route at all
    // and gets Next's real 404 (same page, status and HTML as any unknown URL).
    if (pathname === "/admin" || pathname === ADMIN_PAGE) {
        const allowed = pathname === "/admin" && hasSession && await isAdmin(request)
        const headers = new Headers(request.headers)
        headers.set(ADMIN_HEADER, allowed ? "1" : "0")
        return NextResponse.next({ request: { headers } })
    }

    if (hasSession && pathname === "/") {
        return NextResponse.redirect(new URL("/dashboard", request.url))
    }

    // a plan picked on the pricing page by someone already signed in: straight to paying for it
    const plan = request.nextUrl.searchParams.get("plan")
    if (hasSession && pathname === "/register" && plan) {
        return NextResponse.redirect(new URL(`/dashboard/settings?tab=plan&plan=${encodeURIComponent(plan)}`, request.url))
    }

    if (!hasSession && pathname.startsWith("/dashboard")) {
        return NextResponse.redirect(new URL("/", request.url))
    }

    return NextResponse.next()
}

export const config = {
    matcher: ["/", "/register", "/dashboard/:path*", "/admin", "/admin-area", "/api/:path*"],
}
