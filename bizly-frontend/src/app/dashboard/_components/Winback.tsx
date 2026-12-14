'use client'

import { useEffect, useState } from "react"
import Link from "next/link"
import { useLocale, useTranslations } from "next-intl"
import { ChevronDown, MessageCircle, UserRoundX } from "lucide-react"
import { apiFetch } from "@/lib/api"
import { whatsappNumber } from "@/lib/whatsapp"

type Client = { id: string; name: string; phone: string | null; visits: number; lastVisit: string; daysSince: number; avgGap: number | null }
type Data = { count: number; items: Client[]; locked: boolean; slug: string; bookingEnabled: boolean }

// Regulars who stopped coming: one tap each opens WhatsApp with a "come back" message and the booking link.
// The free plan sees only how many there are.
export default function Winback({ companyName, currency }: { companyName: string; currency: string }) {
    const t = useTranslations("dashboard.winback")
    const locale = useLocale()
    const [data, setData] = useState<Data | null>(null)
    const [sent, setSent] = useState<Set<string>>(new Set())
    const [open, setOpen] = useState(false)

    useEffect(() => {
        let ignore = false
        apiFetch("/api/v1/clients/winback")
            .then(res => res.ok ? res.json() : null)
            .then(d => { if (!ignore && d) setData(d) })
            .catch(() => undefined)
        return () => { ignore = true }
    }, [])

    if (!data || data.count === 0) return null

    function send(c: Client) {
        if (!c.phone || !data) return
        const link = data.bookingEnabled && data.slug ? `${window.location.origin}/book/${data.slug}` : ""
        const text = t("message", { name: c.name.split(" ")[0], company: companyName, link, hasLink: link ? "yes" : "no" })
        // opened right in the tap, so the browser doesn't block it
        window.open(`https://wa.me/${whatsappNumber(c.phone, currency)}?text=${encodeURIComponent(text)}`, "_blank", "noopener")
        setSent(s => new Set(s).add(c.id))
        apiFetch(`/api/v1/clients/${c.id}/winback`, { method: "POST" }).catch(() => undefined)
    }
    const lastVisit = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString(locale, { day: "2-digit", month: "2-digit", timeZone: "UTC" })

    return (
        <section className="rounded-2xl border border-border bg-surface shadow-sm">
            <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open}
                className="flex w-full items-center gap-3 px-5 py-4 text-left cursor-pointer">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-link">
                    <UserRoundX className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                    <span className="block font-display text-xl font-bold text-ink">{t("title", { count: data.count })}</span>
                    <span className="block text-sm text-foreground-muted">{t("subtitle")}</span>
                </span>
                <ChevronDown className={`h-5 w-5 shrink-0 text-foreground-muted transition-transform ${open ? "rotate-180" : ""}`} />
            </button>
            {open && (data.locked ? (
                <div className="border-t border-border px-5 py-4 text-sm">
                    <p className="text-foreground-muted">{t("locked")}</p>
                    <Link href="/dashboard/settings?tab=plan" className="mt-2 inline-block font-semibold text-link hover:underline">{t("seePlans")}</Link>
                </div>
            ) : (
                <>
                    <p className="border-t border-border px-5 pt-3 text-xs text-foreground-muted">{t("hint")}</p>
                    <ul className="divide-y divide-border px-5 pb-2">
                        {data.items.map(c => (
                            <li key={c.id} className="flex items-center gap-3 py-3">
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-sm font-medium text-foreground">{c.name}</span>
                                    <span className="block truncate text-xs text-foreground-muted">
                                        {t("lastVisit", { date: lastVisit(c.lastVisit), days: c.daysSince })}
                                        {c.avgGap !== null && ` · ${t("usualGap", { days: c.avgGap })}`}
                                    </span>
                                </span>
                                {!c.phone ? (
                                    <span className="shrink-0 text-xs text-foreground-subtle">{t("noPhone")}</span>
                                ) : sent.has(c.id) ? (
                                    <span className="shrink-0 text-xs font-medium text-link">{t("sent")}</span>
                                ) : (
                                    <button type="button" onClick={() => send(c)}
                                        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-hover cursor-pointer">
                                        <MessageCircle className="h-4 w-4" />{t("send")}
                                    </button>
                                )}
                            </li>
                        ))}
                    </ul>
                </>
            ))}
        </section>
    )
}
