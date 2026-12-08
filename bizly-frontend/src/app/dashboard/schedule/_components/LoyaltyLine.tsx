'use client'

import { useEffect, useState } from "react"
import { toast } from "sonner"
import { useTranslations } from "next-intl"
import { Gift } from "lucide-react"
import { apiFetch } from "@/lib/api"
import { useApiError } from "@/lib/apiError"

type Card = { enabled: boolean; stamps: number; goal: number; reward: string; ready: boolean }

// The client's loyalty card in the appointment details: how many visits so far, or "reward available" with
// the button to use it. Hidden when the business doesn't use the card (or the plan lacks it).
export default function LoyaltyLine({ customerId }: { customerId: string }) {
    const t = useTranslations("schedule.loyalty")
    const tCommon = useTranslations("common")
    const apiError = useApiError()
    const [card, setCard] = useState<Card | null>(null)
    const [busy, setBusy] = useState(false)

    useEffect(() => {
        let ignore = false
        apiFetch(`/api/v1/clients/${customerId}/loyalty`)
            .then(res => res.ok ? res.json() : null)
            .then(d => { if (!ignore && d) setCard(d) })
            .catch(() => undefined)
        return () => { ignore = true }
    }, [customerId])

    if (!card?.enabled) return null

    async function redeem() {
        setBusy(true)
        try {
            const res = await apiFetch(`/api/v1/clients/${customerId}/loyalty/redeem`, { method: "POST" })
            const data = await res.json().catch(() => null)
            if (!res.ok) return toast.error(apiError(data, tCommon("unexpectedError")))
            setCard(data)
            toast.success(t("redeemed"))
        } catch {
            toast.error(tCommon("unexpectedError"))
        } finally {
            setBusy(false)
        }
    }

    return card.ready ? (
        <div className="mx-6 mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-primary-light px-3 py-2.5 text-sm text-primary">
            <span className="flex items-center gap-2 font-medium"><Gift className="h-4 w-4 shrink-0" />{t("ready", { reward: card.reward })}</span>
            <button type="button" disabled={busy} onClick={redeem}
                className="rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-hover disabled:opacity-50 cursor-pointer">
                {t("use")}
            </button>
        </div>
    ) : (
        <p className="mx-6 mt-3 flex items-center gap-2 text-sm text-foreground-muted">
            <Gift className="h-4 w-4 shrink-0 text-primary" />
            {t("progress", { stamps: card.stamps, goal: card.goal, left: card.goal - card.stamps, reward: card.reward })}
        </p>
    )
}
