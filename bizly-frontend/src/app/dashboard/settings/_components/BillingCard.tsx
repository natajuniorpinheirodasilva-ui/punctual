'use client'

import { useCallback, useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { useLocale, useTranslations } from "next-intl"
import { supportLink } from "@/lib/support"
import { Check, Loader2, X } from "lucide-react"
import { apiFetch } from "@/lib/api"
import { useApiError } from "@/lib/apiError"
import { suggestPlan, type PaidPlanId } from "@/lib/plans"
import TeamSeats from "@/components/ui/TeamSeats"
import { useDialogA11y } from "@/components/ui/useDialogA11y"
import { Card, Field, inputClass, primaryButtonClass, secondaryButtonClass } from "./ui"

type PlanId = PaidPlanId

// states explained in billing.go (billingResponse)
type Billing = {
    enabled: boolean
    has_customer: boolean
    state: "none" | "waiting" | "upgrade" | "scheduled" | "running" | "late" | "canceled"
    plan_id: PlanId | ""
    until: string | null
    invoice: { url: string; due: string; amount: number } | null
    upgrades: Partial<Record<PlanId, number>> // price to move to that plan today
}

type Plan = { id: PlanId; max_staff: number | null; price: { base: number } | null }

// what choosing a plan does, given the current situation
type Choice = { plan: Plan; kind: "start" | "upgrade" | "downgrade" | "keep" }

// texts in settings.plan.billing.perks; each plan lists only what it adds to the one before
const PERKS: Record<PlanId, string[]> = {
    SOLO: ["staff", "bookings", "reminders", "tools"],
    DUO: ["staff", "bookings", "commissions", "pdf"],
    TEAM: ["staff", "bookings", "tabs", "clientPlans", "slug", "pdf"],
    TEAM_PLUS: ["staff", "bookings", "pdf"],
    BUSINESS: ["staff", "bookings", "commissionRules", "pdf"],
}
const POLL_MS = 15_000
const HIDE_KEY = "punctual-trial-plan-dismissed" // holds the plan it was closed for
const POLL_FOR_MS = 10 * 60_000

// Subscribe, change and cancel (owner only). Paying happens on the Asaas page, in another tab; meanwhile this one
// asks the API now and then and shows the new plan by itself. onChange reloads /subscription.
export default function BillingCard({ currentPlan, onTrial, trialEndsAt, staffCount, linkBookings, onChange }: {
    currentPlan: string
    onTrial: boolean
    trialEndsAt: string | null
    staffCount: number
    linkBookings: number // received through the link this month
    onChange: () => void
}) {
    const t = useTranslations("settings.plan.billing")
    const tPlan = useTranslations("settings.plan")
    const tCommon = useTranslations("common")
    const locale = useLocale()
    const apiError = useApiError()
    const [billing, setBilling] = useState<Billing | null>(null)
    const [plans, setPlans] = useState<Plan[]>([])
    const [choice, setChoice] = useState<Choice | null>(null)
    const [canceling, setCanceling] = useState(false)
    const [cpfCnpj, setCpfCnpj] = useState("")
    const [busy, setBusy] = useState(false)
    const [paying, setPaying] = useState(false) // the payment page was opened: wait for it
    const [hidden, setHidden] = useState(false) // trial notice closed; the chosen plan keeps its pay button
    const dialogRef = useRef<HTMLFormElement>(null)
    const close = () => { if (!busy) { setChoice(null); setCanceling(false) } }
    useDialogA11y(dialogRef, close)

    const money = (v: number) => new Intl.NumberFormat(locale, { style: "currency", currency: "BRL" }).format(v)
    // due dates are plain days: noon avoids landing on the day before in another time zone
    const day = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00` : iso)
        .toLocaleDateString(locale, { day: "numeric", month: "long" })
    const planName = (id: string) => tPlan(`plans.${id}`)

    useEffect(() => {
        let ignore = false
        Promise.all([apiFetch("/api/v1/billing"), apiFetch("/api/v1/plans?currency=BRL")])
            .then(async ([billingRes, plansRes]) => {
                if (!billingRes.ok || !plansRes.ok) throw new Error("billing")
                const [b, p] = await Promise.all([billingRes.json(), plansRes.json()])
                if (ignore) return
                setBilling(b)
                setPlans(p)
                // came from the pricing page with a plan picked: open its payment, once
                const url = new URL(window.location.href)
                const picked = (p as Plan[]).find(x => x.id === url.searchParams.get("plan"))
                if (url.searchParams.has("plan")) {
                    url.searchParams.delete("plan")
                    window.history.replaceState(null, "", url)
                }
                const fits = picked?.price && (picked.max_staff === null || staffCount <= picked.max_staff)
                if (picked && fits && b.enabled && b.state === "none" && !b.until) setChoice({ plan: picked, kind: "start" })
                try { setHidden(localStorage.getItem(HIDE_KEY) === b.plan_id) } catch { /* storage blocked: show it */ }
                // the header's "upgrade" button links to #plans: scroll once the list is on screen
                if (url.hash === "#plans") requestAnimationFrame(() => document.getElementById("plans")?.scrollIntoView({ behavior: "smooth" }))
            })
            .catch(() => { if (!ignore) toast.error(tPlan("loadFailed")) })
        return () => { ignore = true }
    }, [tPlan, staffCount])

    const toPay = billing?.state === "waiting" || billing?.state === "upgrade" || billing?.state === "late"

    // quiet: failures here only mean asking again later
    const check = useCallback(async () => {
        const res = await apiFetch("/api/v1/billing/refresh", { method: "POST" }).catch(() => null)
        const data: Billing | null = res?.ok ? await res.json().catch(() => null) : null
        if (!data) return
        setBilling(data)
        if (data.state === "running") {
            setPaying(false)
            toast.success(t("activated", { plan: tPlan(`plans.${data.plan_id}`) }))
            onChange()
        }
    }, [onChange, t, tPlan])

    useEffect(() => {
        if (!toPay) return
        const onBack = () => { if (document.visibilityState === "visible") void check() }
        document.addEventListener("visibilitychange", onBack)
        const started = Date.now()
        const timer = paying ? setInterval(() => {
            if (Date.now() - started > POLL_FOR_MS) setPaying(false)
            else onBack()
        }, POLL_MS) : undefined
        return () => {
            document.removeEventListener("visibilitychange", onBack)
            clearInterval(timer)
        }
    }, [toPay, paying, check])

    async function send(method: "POST" | "DELETE", path: string, body?: object): Promise<Billing | null> {
        setBusy(true)
        try {
            const res = await apiFetch(path, { method, body: body && JSON.stringify(body) })
            const data = await res.json().catch(() => null)
            if (!res.ok || !data) {
                toast.error(apiError(data, tCommon("unexpectedError")))
                return null
            }
            setBilling(data)
            setHidden(false)
            setChoice(null)
            setCanceling(false)
            setCpfCnpj("")
            onChange()
            return data
        } catch {
            toast.error(tCommon("unexpectedError"))
            return null
        } finally {
            setBusy(false)
        }
    }

    async function confirmChoice({ plan, kind }: Choice) {
        const needsPayment = kind === "start" || kind === "upgrade"
        // opened now, inside the click, or the browser would block it after the request
        const tab = needsPayment ? window.open("", "_blank") : null
        if (tab) tab.opener = null
        const data = await send("POST", "/api/v1/billing/subscribe", { plan_id: plan.id, cpf_cnpj: cpfCnpj })
        if (data?.invoice?.url && needsPayment) {
            if (tab) {
                tab.location.href = data.invoice.url
                setPaying(true)
            }
            return // no new tab (blocked): the pay button is on the screen
        }
        tab?.close()
        if (!data) return
        if (kind === "downgrade" && data.until) toast.success(t("scheduledToast", { plan: planName(plan.id), date: day(data.until) }))
        if (kind === "keep") toast.success(t("keptToast", { plan: planName(plan.id) }))
    }

    if (!billing) return <div className="h-48 animate-pulse rounded-xl border border-border bg-surface" />
    if (!billing.enabled) {
        return (
            <Card id="plans" title={t("title")}>
                <p className="text-sm text-foreground-muted">{tPlan("changeSoon")}</p>
            </Card>
        )
    }

    const { state, invoice, until } = billing
    const canHide = state === "waiting" && onTrial
    function hide() {
        setHidden(true)
        try { localStorage.setItem(HIDE_KEY, billing?.plan_id ?? "") } catch { /* storage blocked */ }
    }
    const target = billing.plan_id ? planName(billing.plan_id) : ""
    const inPaidPeriod = until !== null
    const currentPrice = plans.find(p => p.id === currentPlan)?.price?.base ?? 0

    // pointed out only while choosing the first plan
    const bestFit = inPaidPeriod ? undefined : suggestPlan(staffCount, linkBookings)

    const kindOf = (p: Plan): Choice["kind"] => {
        if (!inPaidPeriod) return "start"
        if (p.id === currentPlan) return "keep"
        if (billing.upgrades[p.id]) return "upgrade"
        return (p.price?.base ?? 0) < currentPrice ? "downgrade" : "start"
    }

    // the highlighted plan card is filled in blue, so buttons on it are white
    const onBlueButton = "w-full rounded-lg bg-white px-5 py-2 text-center text-sm font-medium text-[#1c3faa] transition-colors hover:bg-[#e8edf9] active:scale-95 disabled:opacity-50 cursor-pointer"
    const payLink = (className: string) => invoice?.url && (
        <a href={invoice.url} target="_blank" rel="noopener noreferrer" onClick={() => setPaying(true)}
            className={className}>
            {t("pay", { amount: money(invoice.amount) })}
        </a>
    )
    const payButton = payLink(`${primaryButtonClass} inline-flex items-center justify-center`)
    const linkButton = "text-sm font-medium text-link hover:underline disabled:opacity-50 cursor-pointer"
    const currentAsPlan = plans.find(p => p.id === currentPlan)
    const refundLink = supportLink(t("cancelRefundMessage"))
    const showStatus = state !== "none" && !(canHide && hidden && !paying)
    const canCancel = state !== "none" && state !== "canceled"

    return (
        <Card id="plans" title={t("title")} description={t("description")}>
            <div className="space-y-6">
                {showStatus && (
                    <div className="relative space-y-3 rounded-lg bg-background p-4" aria-live="polite">
                        {canHide && (
                            <button type="button" onClick={hide} aria-label={tCommon("close")}
                                className="absolute right-2 top-2 rounded-lg p-1.5 text-foreground-muted transition-colors hover:bg-surface hover:text-foreground cursor-pointer">
                                <X className="h-4 w-4" aria-hidden />
                            </button>
                        )}
                        <div className={`space-y-1 ${canHide ? "pr-8" : ""}`}>
                            <p className="font-medium text-foreground">
                                {canHide && trialEndsAt ? t("trialTitle", { date: day(trialEndsAt) }) : state === "canceled"
                                    ? t("canceledTitle", { plan: target, date: until ? day(until) : "" })
                                    : state === "scheduled"
                                        ? t("scheduledTitle", { plan: planName(currentPlan), date: until ? day(until) : "" })
                                        : t(`${state}Title`, { plan: target })}
                            </p>
                            <p className="text-sm text-foreground-muted">
                                {state === "waiting" && (onTrial ? t(billing.plan_id === currentPlan ? "waitingTrial" : "waitingTrialOther", { plan: target }) : t("waitingBody"))}
                                {state === "upgrade" && t("upgradeBody", { plan: planName(currentPlan), next: target })}
                                {state === "scheduled" && t("scheduledBody", { plan: target, price: money(plans.find(p => p.id === billing.plan_id)?.price?.base ?? 0) })}
                                {state === "running" && (invoice
                                    ? t("runningNext", { amount: money(invoice.amount), date: day(invoice.due) })
                                    : until && t("runningUntil", { date: day(until) }))}
                                {state === "late" && t("lateBody")}
                                {state === "canceled" && t("canceledBody")}
                            </p>
                        </div>
                        {toPay && paying && (
                            <p className="flex items-center gap-2 text-sm text-foreground">
                                <Loader2 className="h-4 w-4 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden />
                                {t("watching")}
                            </p>
                        )}
                        <div className="flex flex-wrap items-center gap-x-5 gap-y-3 empty:hidden">
                            {toPay && (payButton || <button type="button" onClick={() => void check()} className={secondaryButtonClass}>{t("reload")}</button>)}
                            {state === "upgrade" && (
                                <button type="button" disabled={busy} className={linkButton}
                                    onClick={() => { setPaying(false); void send("DELETE", "/api/v1/billing/upgrade") }}>
                                    {t("giveUpUpgrade", { plan: planName(currentPlan) })}
                                </button>
                            )}
                            {(state === "scheduled" || state === "canceled") && currentAsPlan && (
                                <button type="button" disabled={busy} className={secondaryButtonClass}
                                    onClick={() => void confirmChoice({ plan: currentAsPlan, kind: "keep" })}>
                                    {t("keep", { plan: planName(currentPlan) })}
                                </button>
                            )}
                            {state === "running" && invoice?.url && (
                                <a href={invoice.url} target="_blank" rel="noopener noreferrer" className={linkButton}>{t("seeInvoice")}</a>
                            )}
                            {canCancel && (
                                <button type="button" onClick={() => setCanceling(true)} className={linkButton}>{t("cancel")}</button>
                            )}
                        </div>
                    </div>
                )}

                {/* five plans: three over two on wide screens */}
                <ul className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-6">
                    {plans.filter(p => p.price).map(p => {
                        const kind = kindOf(p)
                        const isCurrent = inPaidPeriod && p.id === currentPlan
                        const isTarget = p.id === billing.plan_id && state !== "canceled"
                        const tooSmall = p.max_staff !== null && staffCount > p.max_staff
                        const fits = p.id === bestFit
                        const on = isCurrent || fits
                        const muted = on ? "text-white/85" : "text-foreground-muted"
                        return (
                            <li key={p.id} className={`flex flex-col gap-5 rounded-lg border p-5 sm:max-2xl:last:col-span-2 2xl:col-span-2 2xl:nth-[n+4]:col-span-3 ${on ? "border-[#1c3faa] bg-[#1c3faa] text-white shadow-lg" : "border-border text-foreground"}`}>
                                <div>
                                    <div className="flex min-h-6 flex-wrap items-center justify-between gap-2">
                                        <p className="font-display text-xl font-bold">{planName(p.id)}</p>
                                        {fits && <span className="rounded-sm bg-white px-2 py-0.5 text-xs font-semibold text-[#1c3faa]">{t("fits")}</span>}
                                    </div>
                                    <p className="mt-2">
                                        <span className="font-display text-3xl font-extrabold tracking-tight tabular-nums">{money(p.price!.base)}</span>{" "}
                                        <span className={`text-sm ${muted}`}>{t("perMonth")}</span>
                                    </p>
                                    <p className={`mt-1 text-xs ${muted}`}>
                                        {p.max_staff && p.max_staff > 1
                                            ? t("perPerson", { price: money(p.price!.base / p.max_staff), count: p.max_staff })
                                            : t("perDay", { price: money(p.price!.base / 30) })}
                                    </p>
                                </div>
                                {p.max_staff !== null && (
                                    <div>
                                        <TeamSeats seats={p.max_staff} taken={Math.min(staffCount, p.max_staff)} inverted={on} />
                                    </div>
                                )}
                                <ul className="space-y-2 text-sm">
                                    <li className="font-medium">{t(`perks.${p.id}.lead`)}</li>
                                    {PERKS[p.id].map(perk => (
                                        <li key={perk} className="flex gap-2">
                                            <Check className={`mt-0.5 h-4 w-4 shrink-0 ${on ? "text-white" : "text-link"}`} aria-hidden />
                                            {t(`perks.${p.id}.${perk}`)}
                                        </li>
                                    ))}
                                </ul>
                                <div className="mt-auto space-y-2">
                                    {isTarget && canHide && hidden && !paying && payButton ? payLink(on ? `block ${onBlueButton}` : `block text-center ${primaryButtonClass}`) : isCurrent || isTarget ? (
                                        <p className="py-2 text-center text-sm font-medium">
                                            {isCurrent ? t("current") : t("chosen")}
                                        </p>
                                    ) : (
                                        <button type="button" disabled={tooSmall} onClick={() => setChoice({ plan: p, kind })}
                                            className={on ? onBlueButton : `w-full disabled:cursor-not-allowed ${kind === "downgrade" || tooSmall || (bestFit && !fits) ? `${secondaryButtonClass} disabled:opacity-50` : primaryButtonClass}`}>
                                            {t(inPaidPeriod ? "change" : "subscribe", { plan: planName(p.id) })}
                                        </button>
                                    )}
                                    {tooSmall && <p className="text-center text-xs text-foreground-muted">{t("tooSmall", { count: staffCount })}</p>}
                                    {kind === "upgrade" && !isTarget && (
                                        <p className={`text-center text-xs ${muted}`}>{t("upgradeToday", { amount: money(billing.upgrades[p.id]!) })}</p>
                                    )}
                                </div>
                            </li>
                        )
                    })}
                </ul>

                {bestFit && <p className="text-sm text-foreground-muted">{t("fitsNote")}</p>}

                {canCancel && !showStatus && (
                    <button type="button" onClick={() => setCanceling(true)} className={secondaryButtonClass}>
                        {t("cancel")}
                    </button>
                )}
            </div>

            {(choice?.plan.price || canceling) && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={close}>
                    <form ref={dialogRef} aria-labelledby="billing-dialog-title"
                        onClick={e => e.stopPropagation()}
                        onSubmit={e => {
                            e.preventDefault()
                            if (choice) void confirmChoice(choice)
                            else void send("POST", "/api/v1/billing/cancel").then(ok => { if (ok) { setPaying(false); toast.success(t("canceledToast")) } })
                        }}
                        className="w-full max-w-md space-y-4 rounded-xl border border-border bg-surface p-6 shadow-xl">
                        <h3 id="billing-dialog-title" className="font-display text-2xl font-bold text-ink">
                            {!choice ? t("cancelTitle") : t(inPaidPeriod ? "changeTitle" : "subscribeTitle", { plan: planName(choice.plan.id) })}
                        </h3>
                        {!choice?.plan.price ? (
                            <>
                                <p className="text-sm text-foreground-muted">
                                    {until ? t("cancelPaid", { plan: planName(currentPlan), date: day(until) }) : t("cancelUnpaid")}
                                </p>
                                {/* CDC art. 49: the refund is manual for now, so say where to ask for it */}
                                {until && (
                                    <p className="text-sm text-foreground-muted">
                                        {t("cancelRefund")}{" "}
                                        {refundLink && <a href={refundLink} target="_blank" rel="noopener noreferrer" className="font-medium text-link hover:underline">{t("cancelRefundAction")}</a>}
                                    </p>
                                )}
                            </>
                        ) : (
                            <>
                                <p className="text-sm text-foreground">
                                    {choice.kind === "upgrade"
                                        ? t("confirmUpgrade", { amount: money(billing.upgrades[choice.plan.id] ?? 0), date: day(until!), price: money(choice.plan.price.base) })
                                        : choice.kind === "downgrade"
                                            ? t("confirmDowngrade", { plan: planName(currentPlan), next: planName(choice.plan.id), date: day(until!), price: money(choice.plan.price.base) })
                                            : t("confirmStart", { price: money(choice.plan.price.base) })}
                                </p>
                                {choice.kind === "start" && onTrial && <p className="text-sm text-foreground-muted">{t("confirmTrial", { plan: planName(choice.plan.id) })}</p>}
                                {!billing.has_customer && (
                                    <Field label={t("document")} htmlFor="billing-document" hint={t("documentHint")}>
                                        <input id="billing-document" required autoFocus autoComplete="off" maxLength={18}
                                            value={cpfCnpj} onChange={e => setCpfCnpj(e.target.value)} className={inputClass} />
                                    </Field>
                                )}
                            </>
                        )}
                        <div className="flex justify-end gap-3">
                            <button type="button" onClick={close} disabled={busy} className={secondaryButtonClass}>{choice ? t("back") : t("stay")}</button>
                            <button type="submit" disabled={busy} className={choice ? primaryButtonClass : `${secondaryButtonClass} disabled:opacity-50`}>
                                {busy ? t("wait") : !choice ? t("cancel") : choice.kind === "downgrade" ? t("schedule") : t("goToPayment")}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </Card>
    )
}
