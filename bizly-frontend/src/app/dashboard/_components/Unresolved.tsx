'use client'

import { useEffect, useState } from "react"
import { toast } from "sonner"
import { useLocale, useTranslations } from "next-intl"
import { CircleHelp } from "lucide-react"
import { apiFetch } from "@/lib/api"
import { useApiError } from "@/lib/apiError"
import type { Appointment } from "../schedule/_components/types"
import { formatDay } from "../schedule/_components/dates"

type Data = { count: number; items: Appointment[] }

const SHOWN = 5

// Past appointments still "scheduled": they count as visits (clients who stopped coming, loyalty card), so a
// no-show left like that inflates both. One tap settles each: came or didn't.
export default function Unresolved() {
    const t = useTranslations("dashboard.unresolved")
    const tCommon = useTranslations("common")
    const apiError = useApiError()
    const locale = useLocale()
    const [data, setData] = useState<Data | null>(null)
    const [all, setAll] = useState(false)
    const [busy, setBusy] = useState<string | null>(null)

    // The API sends only the newest batch; when that batch runs out but the count says more are left,
    // fetch again so the rest show up.
    const needsMore = !!data && data.items.length === 0 && data.count > 0
    useEffect(() => {
        if (data && !needsMore) return
        let ignore = false
        apiFetch("/api/v1/appointments/unresolved")
            .then(res => res.ok ? res.json() : null)
            .then(d => { if (!ignore && d) setData(d) })
            .catch(() => undefined)
        return () => { ignore = true }
    }, [data, needsMore])

    if (!data || data.count === 0 || data.items.length === 0) return null

    async function settle(apt: Appointment, status: "COMPLETED" | "NO_SHOW") {
        setBusy(apt.id)
        try {
            const res = await apiFetch(`/api/v1/appointments/${apt.id}/status`, { method: "PATCH", body: JSON.stringify({ status }) })
            if (!res.ok) {
                const body = await res.json().catch(() => null)
                return toast.error(apiError(body, tCommon("unexpectedError")))
            }
            setData(d => d && { count: d.count - 1, items: d.items.filter(x => x.id !== apt.id) })
        } catch {
            toast.error(tCommon("unexpectedError"))
        } finally {
            setBusy(null)
        }
    }

    const items = all ? data.items : data.items.slice(0, SHOWN)
    return (
        <section className="rounded-2xl border border-amber-500/30 bg-amber-500/5 shadow-sm">
            <div className="flex gap-3 px-5 py-4">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-amber-600">
                    <CircleHelp className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                    <h2 className="font-display text-xl font-bold text-ink">{t("title", { count: data.count })}</h2>
                    <p className="text-sm text-foreground-muted">{t("subtitle")}</p>
                </div>
            </div>
            <ul className="divide-y divide-border border-t border-border">
                {items.map(a => (
                    <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 text-sm">
                        <span className="min-w-0">
                            <span className="font-medium text-foreground">{a.clientName}</span>
                            <span className="text-foreground-muted"> · {formatDay(a.date, { day: "2-digit", month: "2-digit" }, locale)} {a.time} · {a.serviceName}</span>
                        </span>
                        <span className="flex shrink-0 gap-2">
                            <button type="button" disabled={busy === a.id} onClick={() => settle(a, "COMPLETED")}
                                className="rounded-md border border-border bg-surface px-3.5 py-2 text-sm sm:px-2.5 sm:py-1 sm:text-xs font-semibold text-emerald-700 hover:bg-emerald-500/10 disabled:opacity-50 dark:text-emerald-400 cursor-pointer">
                                {t("came")}
                            </button>
                            <button type="button" disabled={busy === a.id} onClick={() => settle(a, "NO_SHOW")}
                                className="rounded-md border border-border bg-surface px-3.5 py-2 text-sm sm:px-2.5 sm:py-1 sm:text-xs font-semibold text-red-600 hover:bg-red-500/10 disabled:opacity-50 cursor-pointer">
                                {t("noShow")}
                            </button>
                        </span>
                    </li>
                ))}
            </ul>
            {data.items.length > SHOWN && (
                <button type="button" onClick={() => setAll(v => !v)} className="w-full border-t border-border px-5 py-2.5 text-sm font-medium text-link hover:bg-surface-hover cursor-pointer">
                    {all ? t("showLess") : t("showAll", { count: data.items.length - SHOWN })}
                </button>
            )}
        </section>
    )
}
