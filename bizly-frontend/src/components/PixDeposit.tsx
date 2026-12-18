'use client'

import { useEffect, useState } from "react"
import { useLocale, useTranslations } from "next-intl"
import { toast } from "sonner"
import { Check, Copy, MessageCircle, TimerOff } from "lucide-react"
import { whatsappNumber } from "@/lib/whatsapp"

export type PublicDeposit = {
    amount: number
    rest: number // the rest of the price, paid at the appointment
    dueAt: string | null
    paid: boolean
    expired: boolean
    // only while it is still waiting
    pixCode?: string
    keyType?: string
    key?: string
    name?: string
    ref?: string
}

// The deposit a client pays by Pix to the business (booking confirmation and the client's appointment link):
// the QR code and the "copia e cola" while waiting, then paid or expired.
export default function PixDeposit({ deposit, company, phone, currency = "BRL" }: {
    deposit: PublicDeposit
    company: string
    phone?: string | null
    currency?: string
}) {
    const t = useTranslations("deposit")
    const locale = useLocale()
    const [qr, setQr] = useState<string | null>(null)
    const money = new Intl.NumberFormat(locale, { style: "currency", currency }).format(deposit.amount)

    useEffect(() => {
        if (!deposit.pixCode) return
        let ignore = false
        import("qrcode")
            .then(m => m.default.toDataURL(deposit.pixCode!, { width: 480, margin: 1, errorCorrectionLevel: "M" }))
            .then(url => { if (!ignore) setQr(url) })
            .catch(() => undefined) // the "copia e cola" still works
        return () => { ignore = true }
    }, [deposit.pixCode])

    if (deposit.paid) {
        return (
            <div className="flex gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-5 py-4 text-emerald-800 dark:text-emerald-300">
                <Check className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={3} />
                <div>
                    <p className="font-semibold">{t("paidTitle")}</p>
                    <p className="mt-0.5 text-sm">{t("paidText", { amount: money })}</p>
                </div>
            </div>
        )
    }
    if (deposit.expired || !deposit.pixCode) {
        return (
            <div className="flex gap-3 rounded-2xl border border-red-500/30 bg-red-500/10 px-5 py-4 text-red-800 dark:text-red-300">
                <TimerOff className="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                    <p className="font-semibold">{t("expiredTitle")}</p>
                    <p className="mt-0.5 text-sm">{t("expiredText")}</p>
                </div>
            </div>
        )
    }

    const due = deposit.dueAt ? new Date(deposit.dueAt) : null
    const sameDay = due && due.toDateString() === new Date().toDateString()
    const dueLabel = due && (sameDay
        ? t("dueToday", { time: due.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" }) })
        : t("dueOn", { when: due.toLocaleString(locale, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) }))
    const receipt = phone && `https://wa.me/${whatsappNumber(phone, currency)}?text=${encodeURIComponent(t("receiptMessage", { amount: money, ref: deposit.ref ?? "" }))}`

    async function copyCode() {
        try {
            await navigator.clipboard.writeText(deposit.pixCode!)
            toast.success(t("copied"))
        } catch {
            toast.error(t("copyFailed"))
        }
    }

    return (
        <section aria-labelledby="pix-deposit" className="overflow-hidden rounded-2xl border-2 border-primary bg-surface">
            <div className="bg-primary px-5 py-4 text-white">
                <h2 id="pix-deposit" className="font-semibold">{t("title")}</h2>
                <p className="mt-1 flex items-baseline justify-between gap-3">
                    <span className="font-display text-3xl font-bold tabular-nums">{money}</span>
                    {dueLabel && <span className="text-right text-sm text-white/85">{dueLabel}</span>}
                </p>
                <p className="mt-1 text-sm text-white/85">{deposit.rest > 0 ? t("rest", { amount: new Intl.NumberFormat(locale, { style: "currency", currency }).format(deposit.rest) }) : t("restNone")}</p>
            </div>
            <div className="space-y-4 px-5 py-5">
                <p className="text-sm text-foreground-muted">{t("text", { company })}</p>
                {qr && (
                    // eslint-disable-next-line @next/next/no-img-element -- a data URL made in the browser
                    <img src={qr} alt={t("qrAlt")} width={200} height={200} className="mx-auto h-48 w-48 rounded-lg bg-white p-2" />
                )}
                <button type="button" onClick={copyCode}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3.5 text-base font-semibold text-white transition-colors hover:bg-primary-hover cursor-pointer">
                    <Copy className="h-5 w-5" />{t("copy")}
                </button>
                <dl className="space-y-1.5 rounded-xl bg-background px-4 py-3 text-sm">
                    {deposit.name && <div className="flex justify-between gap-4"><dt className="text-foreground-muted">{t("receiver")}</dt><dd className="text-right font-medium">{deposit.name}</dd></div>}
                    {deposit.key && (
                        <div className="flex justify-between gap-4">
                            <dt className="shrink-0 text-foreground-muted">{t(`keyTypes.${deposit.keyType ?? "RANDOM"}`)}</dt>
                            <dd className="min-w-0 break-all text-right font-medium select-all">{deposit.key}</dd>
                        </div>
                    )}
                    {deposit.ref && <div className="flex justify-between gap-4"><dt className="text-foreground-muted">{t("ref")}</dt><dd className="font-mono text-right font-medium">{deposit.ref}</dd></div>}
                </dl>
                <p className="text-xs leading-relaxed text-foreground-muted">{t("after")}</p>
                {receipt && (
                    <a href={receipt} target="_blank" rel="noreferrer"
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-border-strong bg-surface px-5 py-3 text-sm font-semibold text-foreground transition-colors hover:bg-surface-muted">
                        <MessageCircle className="h-4 w-4" />{t("sendReceipt")}
                    </a>
                )}
            </div>
        </section>
    )
}
