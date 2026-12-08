'use client'

import { useState } from "react"
import { toast } from "sonner"
import { useTranslations } from "next-intl"
import { Repeat } from "lucide-react"
import { apiFetch } from "@/lib/api"
import { useApiError } from "@/lib/apiError"

// A regular client's appointment: says so, and cancels this one and the next ones (asks once before).
export default function SeriesLine({ appointmentId, canCancel, onCancelled }: {
    appointmentId: string
    canCancel: boolean
    onCancelled: () => void
}) {
    const t = useTranslations("schedule.series")
    const tCommon = useTranslations("common")
    const apiError = useApiError()
    const [confirming, setConfirming] = useState(false)
    const [busy, setBusy] = useState(false)

    async function cancel() {
        setBusy(true)
        try {
            const res = await apiFetch(`/api/v1/appointments/${appointmentId}/series/cancel`, { method: "POST" })
            const data = await res.json().catch(() => null)
            if (!res.ok) return toast.error(apiError(data, tCommon("unexpectedError")))
            toast.success(t("cancelled", { count: data.cancelled }))
            onCancelled()
        } catch {
            toast.error(tCommon("unexpectedError"))
        } finally {
            setBusy(false)
        }
    }

    return (
        <div className="mx-6 mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-foreground-muted">
            <span className="flex items-center gap-2"><Repeat className="h-4 w-4 shrink-0 text-primary" />{t("label")}</span>
            {canCancel && (confirming ? (
                <span className="flex items-center gap-2">
                    <button type="button" disabled={busy} onClick={cancel}
                        className="rounded-md bg-red-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-600 disabled:opacity-50 cursor-pointer">
                        {t("confirm")}
                    </button>
                    <button type="button" onClick={() => setConfirming(false)} className="text-xs hover:text-foreground cursor-pointer">{tCommon("cancel")}</button>
                </span>
            ) : (
                <button type="button" onClick={() => setConfirming(true)} className="text-xs font-medium text-red-500 hover:underline cursor-pointer">
                    {t("cancelNext")}
                </button>
            ))}
        </div>
    )
}
