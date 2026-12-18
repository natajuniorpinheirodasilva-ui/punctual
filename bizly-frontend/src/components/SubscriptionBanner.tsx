'use client'

import { useEffect, useState } from "react"
import Link from "next/link"
import { useLocale, useTranslations } from "next-intl"
import { X } from "lucide-react"
import { apiFetch } from "@/lib/api"

type Subscription = {
    status: "FREE" | "TRIALING" | "ACTIVE" | "PAST_DUE" | "CANCELED"
    trial_ends_at: string | null
    access: "full" | "read_only"
    team_paused?: boolean // free plan with a team left from the trial: only the owner (who sees this) works
}

const DAY_MS = 24 * 60 * 60 * 1000

// The trial notice can be closed; it comes back 7 days and 1 day before the end (same days as trialnotice.go in the API).
function trialStage(daysLeft: number) {
    return daysLeft <= 1 ? "1" : daysLeft <= 7 ? "7" : "start"
}
const trialKey = (endsAt: string, stage: string) => `punctual-trial-dismissed-${endsAt.slice(0, 10)}-${stage}`
// "the trial ended" is closed once for good (per trial)
const freeKey = (endsAt: string) => `punctual-free-dismissed-${endsAt.slice(0, 10)}`

// calendar days until a date: 0 = today, 1 = tomorrow
function calendarDays(iso: string) {
    const end = new Date(iso), now = new Date()
    return Math.round((new Date(end.getFullYear(), end.getMonth(), end.getDate()).getTime()
        - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / DAY_MS)
}

// Shows trial days left, a payment warning or the read-only notice. Hidden for active plans.
export default function SubscriptionBanner() {
    const t = useTranslations("banner")
    const tCommon = useTranslations("common")
    const locale = useLocale()
    const [dismissed, setDismissed] = useState(false)
    const [sub, setSub] = useState<Subscription | null>(null)
    const [daysLeft, setDaysLeft] = useState<number>(0)
    const [justFree, setJustFree] = useState(false) // trial ended less than a week ago

    useEffect(() => {
        let ignore = false
        apiFetch("/api/v1/subscription")
            .then(res => (res.ok ? res.json() : null))
            .then((data: Subscription | null) => {
                if (ignore || !data) return
                if (data.trial_ends_at) {
                    const left = new Date(data.trial_ends_at).getTime() - Date.now()
                    const days = Math.max(0, calendarDays(data.trial_ends_at))
                    setDaysLeft(days)
                    try {
                        setDismissed(localStorage.getItem(trialKey(data.trial_ends_at, trialStage(days))) === "1")
                    } catch { /* storage blocked: show it */ }
                    let freeClosed = false
                    try { freeClosed = localStorage.getItem(freeKey(data.trial_ends_at)) === "1" } catch { /* storage blocked: show it */ }
                    setJustFree(data.status === "FREE" && left > -7 * DAY_MS && !freeClosed)
                }
                setSub(data)
            })
            .catch(() => {})
        return () => { ignore = true }
    }, [])

    if (!sub) return null

    if (sub.team_paused || sub.access === "read_only") {
        return (
            <div role="alert" className="border-b border-danger-border bg-danger-light px-4 py-2.5 text-sm text-danger-dark sm:px-6 lg:px-8">
                {t("teamPaused")}
            </div>
        )
    }

    // the trial just ended: say once (for a week) that the account went to the free plan
    if (justFree && sub.trial_ends_at) {
        const endsAt = sub.trial_ends_at
        const dismiss = () => {
            setJustFree(false)
            try { localStorage.setItem(freeKey(endsAt), "1") } catch { /* storage blocked */ }
        }
        return (
            <div className="flex items-center gap-3 border-b border-border bg-surface-muted px-4 py-2 text-sm text-foreground sm:px-6 lg:px-8">
                <p className="min-w-0 flex-1">{t("freeNow")}</p>
                <button type="button" onClick={dismiss} aria-label={tCommon("close")}
                    className="shrink-0 rounded-lg p-1.5 transition-colors hover:bg-surface-hover cursor-pointer">
                    <X className="h-4 w-4" aria-hidden />
                </button>
            </div>
        )
    }

    if (sub.status === "PAST_DUE") {
        return (
            <div role="alert" className="border-b border-danger-border bg-danger-light px-4 py-2.5 text-sm text-danger-dark sm:px-6 lg:px-8">
                {t("pastDue")}
            </div>
        )
    }

    if (sub.status === "TRIALING" && sub.trial_ends_at && !dismissed) {
        const endsAt = sub.trial_ends_at
        const dismiss = () => {
            setDismissed(true)
            try { localStorage.setItem(trialKey(endsAt, trialStage(daysLeft)), "1") } catch { /* storage blocked */ }
        }
        return (
            <div className="flex items-center gap-3 border-b border-primary-border bg-primary-light px-4 py-2 text-sm text-primary-dark sm:px-6 lg:px-8">
                <p className="min-w-0 flex-1">
                    {t("trial", { days: daysLeft, date: new Date(endsAt).toLocaleDateString(locale, { day: "numeric", month: "long" }) })}{" "}
                    <Link href="/dashboard/settings?tab=plan" className="font-semibold underline underline-offset-2">{t("trialPlans")}</Link>
                </p>
                <button type="button" onClick={dismiss} aria-label={tCommon("close")}
                    className="shrink-0 rounded-lg p-1.5 transition-colors hover:bg-primary/10 cursor-pointer">
                    <X className="h-4 w-4" aria-hidden />
                </button>
            </div>
        )
    }

    return null
}
