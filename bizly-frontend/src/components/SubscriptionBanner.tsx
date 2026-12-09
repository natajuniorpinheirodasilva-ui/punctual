'use client'

import { useEffect, useState } from "react"
import { useTranslations } from "next-intl"
import { apiFetch } from "@/lib/api"

type Subscription = {
    status: "FREE" | "TRIALING" | "ACTIVE" | "PAST_DUE" | "CANCELED"
    trial_ends_at: string | null
    access: "full" | "read_only"
    team_paused?: boolean // free plan with a team left from the trial: only the owner (who sees this) works
}

const DAY_MS = 24 * 60 * 60 * 1000

// Shows trial days left, a payment warning or the read-only notice. Hidden for active plans.
export default function SubscriptionBanner() {
    const t = useTranslations("banner")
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
                    setDaysLeft(Math.max(1, Math.ceil(left / DAY_MS)))
                    setJustFree(data.status === "FREE" && left > -7 * DAY_MS)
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
    if (justFree) {
        return (
            <div className="border-b border-border bg-surface-muted px-4 py-2.5 text-sm text-foreground sm:px-6 lg:px-8">
                {t("freeNow")}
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

    if (sub.status === "TRIALING" && sub.trial_ends_at) {
        return (
            <div className="border-b border-primary-border bg-primary-light px-4 py-2.5 text-sm text-primary-dark sm:px-6 lg:px-8">
                {t("trial", { days: daysLeft })}
            </div>
        )
    }

    return null
}
