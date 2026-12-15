// How the visitor reached the site, sent only if they create an account. Kept in memory: no cookie, nothing saved on
// the device, gone when the tab closes or reloads. Links between our pages don't reload, so it lasts until sign-up.
export type Origin = { source: string; referrer: string }

let origin: Origin | null = null

export function rememberOrigin() {
    origin ??= readOrigin()
}

export function signupOrigin(): Origin {
    return origin ?? readOrigin()
}

function readOrigin(): Origin {
    const params = new URLSearchParams(window.location.search)
    const tag = params.get("ref") || params.get("utm_source") || ""
    // clients of a business, coming from its booking page
    const fromBooking = /^\/(book|a)\//.test(window.location.pathname)
    let referrer = ""
    try {
        const host = new URL(document.referrer).hostname
        if (host !== window.location.hostname) referrer = host
    } catch { /* no referrer */ }
    return { source: tag || (fromBooking ? "booking-page" : ""), referrer }
}
