// How people reach Punctual's support, set at build time. E-mail first (NEXT_PUBLIC_SUPPORT_EMAIL); the
// WhatsApp number (digits with country code) is the fallback. Neither set = no support button.
const email = (process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? "").trim()
const number = (process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP ?? "").replace(/\D/g, "")

export function supportLink(text: string): string | null {
    if (email) return `mailto:${email}?subject=${encodeURIComponent("Punctual")}&body=${encodeURIComponent(text)}`
    return number ? `https://wa.me/${number}?text=${encodeURIComponent(text)}` : null
}
