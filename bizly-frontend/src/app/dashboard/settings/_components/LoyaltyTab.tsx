'use client'

import { useEffect, useState } from "react"
import { toast } from "sonner"
import { useTranslations } from "next-intl"
import { apiFetch } from "@/lib/api"
import { useApiError } from "@/lib/apiError"
import PaidFeature, { isPaidOnly } from "@/components/PaidFeature"
import { Card, Note, Row, Rows, ToggleRow, inputClass, primaryButtonClass } from "./ui"

type Settings = { enabled: boolean; goal: number; reward: string }

// Loyalty card: every N visits the client earns a reward. The count comes from the schedule.
export default function LoyaltyTab() {
    const t = useTranslations("settings.loyalty")
    const tCommon = useTranslations("common")
    const apiError = useApiError()
    const [s, setS] = useState<Settings | null>(null)
    const [isSaving, setIsSaving] = useState(false)
    const [paidOnly, setPaidOnly] = useState(false)

    useEffect(() => {
        let ignore = false
        apiFetch("/api/v1/settings/loyalty")
            .then(async res => {
                if (ignore) return
                if (!res.ok) return toast.error(t("loadFailed"))
                const data: Settings = await res.json()
                // off: suggest the most common card
                if (!ignore) setS(data.enabled ? data : { enabled: false, goal: 10, reward: data.reward || t("defaultReward") })
            })
            .catch(() => { if (!ignore) toast.error(tCommon("unexpectedError")) })
        return () => { ignore = true }
    }, [t, tCommon])

    if (paidOnly) return <PaidFeature feature="loyalty" />
    if (!s) return <div className="h-64 animate-pulse rounded-xl border border-border bg-surface" />

    async function save(next: Settings) {
        setIsSaving(true)
        try {
            const res = await apiFetch("/api/v1/settings/loyalty", { method: "PUT", body: JSON.stringify(next) })
            if (await isPaidOnly(res)) return setPaidOnly(true)
            const data = await res.json().catch(() => null)
            if (!res.ok) return toast.error(apiError(data, t("saveFailed")))
            setS(data)
            toast.success(next.enabled ? t("saved") : t("turnedOff"))
        } catch {
            toast.error(tCommon("unexpectedError"))
        } finally {
            setIsSaving(false)
        }
    }

    return (
        <Card title={t("title")} description={t("description")}
            footer={s.enabled && (
                <button type="button" disabled={isSaving} onClick={() => save(s)} className={primaryButtonClass}>
                    {isSaving ? tCommon("saving") : tCommon("save")}
                </button>
            )}>
            <Rows>
                <ToggleRow label={t("enable")} description={t("enableHint")} checked={s.enabled} disabled={isSaving}
                    onChange={on => save({ ...s, enabled: on })} />
                {s.enabled && <>
                    <Row label={t("goal")} htmlFor="loyalty-goal" description={t("goalHint")}>
                        <input id="loyalty-goal" type="number" min={2} max={50} className={inputClass}
                            value={s.goal} onChange={e => setS({ ...s, goal: Number(e.target.value) })} />
                    </Row>
                    <Row label={t("reward")} htmlFor="loyalty-reward" description={t("rewardHint")}>
                        <input id="loyalty-reward" maxLength={80} className={inputClass} placeholder={t("defaultReward")}
                            value={s.reward} onChange={e => setS({ ...s, reward: e.target.value })} />
                    </Row>
                    <div className="space-y-2">
                        <p className="rounded-lg bg-primary-light px-3 py-2 text-sm text-foreground">
                            {t("preview", { goal: s.goal || 0, reward: s.reward || t("defaultReward") })}
                        </p>
                        <Note>{t("howItCounts")}</Note>
                    </div>
                </>}
            </Rows>
        </Card>
    )
}
