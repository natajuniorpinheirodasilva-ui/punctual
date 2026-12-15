'use client'

import GuideLink from "@/components/GuideLink"
import { useEffect, useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { useLocale, useTranslations } from "next-intl"
import { ChevronRight, Copy, Edit, Info, MessageCircle, Plus, RefreshCw, Trash, X } from "lucide-react"
import { whatsappNumber } from "@/lib/whatsapp"
import { apiFetch } from "@/lib/api"
import { useApiError } from "@/lib/apiError"
import { useSession } from "@/components/Session"
import PaidFeature, { isPaidOnly } from "@/components/PaidFeature"
import { SheetHandle, useSheetDrag } from "@/components/ui/useSheetDrag"
import { Field, inputClass, primaryButtonClass, secondaryButtonClass } from "../settings/_components/ui"
import MoneyInput from "@/components/ui/MoneyInput"

type Period = "WEEK" | "FORTNIGHT" | "MONTH"
const PERIODS: Period[] = ["WEEK", "FORTNIGHT", "MONTH"]

type PlanOptions = {
    period: Period
    uses: number | null // per period; null = unlimited
    maxPerWeek: number | null
    commission: boolean
    noShowCounts: boolean
}

type Plan = PlanOptions & {
    id: string
    name: string
    price: number
    serviceIds: string[]
    isActive: boolean
    subscribers: number
}

type Subscriber = {
    id: string
    clientId: string
    clientName: string
    clientPhone: string | null
    planId: string
    planName: string
    price: number
    period: Period
    uses: number | null
    startedOn: string
    periodStart: string
    periodEnd: string
    used: number
    paid: boolean
    link: string // token of the personal booking link
}

type Service = { id: string; name: string }
type Client = { id: string; name: string; phone: string | null }

type PlanForm = PlanOptions & { name: string; price: string; serviceIds: string[] }
const EMPTY_PLAN: PlanForm = {
    name: "", price: "", serviceIds: [],
    period: "MONTH", uses: 4, maxPerWeek: null, commission: false, noShowCounts: true,
}

// Recurring plans the business sells to its own clients. Payment is marked by hand for now.
export default function PlansPage() {
    const t = useTranslations("clientPlans")
    const tCommon = useTranslations("common")
    const tPaid = useTranslations("paidFeature")
    const locale = useLocale()
    const apiError = useApiError()
    const { me, isManager } = useSession()

    const [plans, setPlans] = useState<Plan[]>([])
    const [subscribers, setSubscribers] = useState<Subscriber[]>([])
    const [services, setServices] = useState<Service[]>([])
    const [currency, setCurrency] = useState("BRL")
    const [isLoading, setIsLoading] = useState(true)
    const [slug, setSlug] = useState("")
    const [linkOnly, setLinkOnly] = useState(false)

    const [planModal, setPlanModal] = useState(false)
    const [editingId, setEditingId] = useState<string | null>(null)
    const [form, setForm] = useState<PlanForm>(EMPTY_PLAN)
    const [isSaving, setIsSaving] = useState(false)
    const { sheetRef: planRef, dragProps: planDrag } = useSheetDrag(() => setPlanModal(false))

    const [subModal, setSubModal] = useState(false)

    const [busy, setBusy] = useState<string | null>(null) // subscription id with a request running
    const [toCancel, setToCancel] = useState<Subscriber | null>(null)
    // the subscriber whose details are open (by id: the row is re-read after each change)
    const [openId, setOpenId] = useState<string | null>(null)
    const [toDelete, setToDelete] = useState<Plan | null>(null)

    // bumped after each change: the effect below fetches everything again
    const [version, setVersion] = useState(0)
    const [paidOnly, setPaidOnly] = useState(false) // the free plan: show what it is and where to get it
    const [canSell, setCanSell] = useState(false) // false on Solo: existing subscribers go on, nothing new
    const reload = () => setVersion(v => v + 1)

    useEffect(() => {
        if (!isManager) return
        let ignore = false
        async function load() {
            try {
                const [plansRes, subsRes, servicesRes, companyRes] = await Promise.all([
                    apiFetch("/api/v1/client-plans"),
                    apiFetch("/api/v1/client-plans/subscribers"),
                    apiFetch("/api/v1/services"),
                    apiFetch("/api/v1/settings/company"),
                ])
                const [bookingRes, settingsRes, subscriptionRes] = await Promise.all([
                    apiFetch("/api/v1/settings/booking"),
                    apiFetch("/api/v1/client-plans/settings"),
                    apiFetch("/api/v1/subscription"),
                ])
                if (ignore) return
                if (await isPaidOnly(plansRes)) {
                    setPaidOnly(true)
                    return
                }
                if (!plansRes.ok || !subsRes.ok) {
                    toast.error(t("toasts.loadFailed"))
                    return
                }
                const [planList, subList] = await Promise.all([plansRes.json(), subsRes.json()])
                const sells = !subscriptionRes.ok || (await subscriptionRes.json()).features.includes("client_plans")
                if (ignore) return
                setCanSell(sells)
                setPaidOnly(!sells && planList.length === 0 && subList.length === 0)
                setPlans(planList)
                setSubscribers(subList)
                if (servicesRes.ok) setServices(await servicesRes.json())
                if (companyRes.ok) setCurrency((await companyRes.json()).currency)
                if (bookingRes.ok) setSlug((await bookingRes.json()).slug ?? "")
                if (settingsRes.ok) setLinkOnly((await settingsRes.json()).linkOnly)
            } catch {
                if (!ignore) toast.error(tCommon("unexpectedError"))
            } finally {
                if (!ignore) setIsLoading(false)
            }
        }
        load()
        return () => { ignore = true }
    }, [isManager, version, t, tCommon])

    const money = (v: number) => new Intl.NumberFormat(locale, { style: "currency", currency }).format(v)
    const shortDate = (d: string) =>
        new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit", timeZone: "UTC" }).format(new Date(d + "T00:00:00Z"))

    const personalLink = (sub: Subscriber) => `${window.location.origin}/book/${slug}?plano=${sub.link}`

    async function copyLink(sub: Subscriber) {
        try {
            await navigator.clipboard.writeText(personalLink(sub))
            toast.success(t("toasts.linkCopied"))
        } catch {
            toast.error(tCommon("unexpectedError"))
        }
    }

    function sendLink(sub: Subscriber) {
        const text = encodeURIComponent(t("linkMessage", { name: sub.clientName.split(" ")[0], link: personalLink(sub) }))
        const to = sub.clientPhone ? whatsappNumber(sub.clientPhone, currency) : ""
        window.open(`https://wa.me/${to}?text=${text}`, "_blank", "noopener,noreferrer")
    }

    async function toggleLinkOnly(value: boolean) {
        setLinkOnly(value)
        try {
            const res = await apiFetch("/api/v1/client-plans/settings", { method: "PUT", body: JSON.stringify({ linkOnly: value }) })
            if (!res.ok) {
                setLinkOnly(!value)
                toast.error(apiError(await res.json().catch(() => null), tCommon("unexpectedError")))
                return
            }
            toast.success(t("toasts.settingsSaved"))
        } catch {
            setLinkOnly(!value)
            toast.error(tCommon("unexpectedError"))
        }
    }

    function openCreate() {
        setEditingId(null)
        setForm(EMPTY_PLAN)
        setPlanModal(true)
    }

    function openEdit(p: Plan) {
        setEditingId(p.id)
        setForm({
            name: p.name, price: String(p.price), serviceIds: p.serviceIds,
            period: p.period, uses: p.uses, maxPerWeek: p.maxPerWeek, commission: p.commission, noShowCounts: p.noShowCounts,
        })
        setPlanModal(true)
    }

    async function savePlan(e: React.FormEvent) {
        e.preventDefault()
        const price = Number(form.price.replace(",", "."))
        if (!form.name.trim()) return toast.error(t("validation.nameRequired"))
        if (!(price > 0)) return toast.error(t("validation.invalidPrice"))
        if (form.serviceIds.length === 0) return toast.error(t("validation.servicesRequired"))

        setIsSaving(true)
        try {
            const res = await apiFetch(editingId ? `/api/v1/client-plans/${editingId}` : "/api/v1/client-plans", {
                method: editingId ? "PUT" : "POST",
                body: JSON.stringify({ ...form, price }),
            })
            if (!res.ok) {
                toast.error(apiError(await res.json().catch(() => null), tCommon("unexpectedError")))
                return
            }
            setPlanModal(false)
            toast.success(editingId ? t("toasts.planUpdated") : t("toasts.planCreated"))
            reload()
        } catch {
            toast.error(tCommon("unexpectedError"))
        } finally {
            setIsSaving(false)
        }
    }

    async function deletePlan(p: Plan) {
        setToDelete(null)
        try {
            const res = await apiFetch(`/api/v1/client-plans/${p.id}`, { method: "DELETE" })
            if (!res.ok) {
                toast.error(apiError(await res.json().catch(() => null), tCommon("unexpectedError")))
                return
            }
            toast.success(t("toasts.planDeleted"))
            reload()
        } catch {
            toast.error(tCommon("unexpectedError"))
        }
    }

    // subscriber actions share one shape: request, then reload
    async function act(sub: Subscriber, path: string, method: string, success: string) {
        setBusy(sub.id)
        try {
            const res = await apiFetch(path, { method })
            if (!res.ok) {
                toast.error(apiError(await res.json().catch(() => null), tCommon("unexpectedError")))
                return
            }
            toast.success(success)
            reload()
        } catch {
            toast.error(tCommon("unexpectedError"))
        } finally {
            setBusy(null)
        }
    }

    if (me && !isManager) return null // the API refuses anyway; staff don't see this page in the menu
    if (paidOnly) return (
        <main className="space-y-8">
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-ink">{t("title")}</h1>
            <PaidFeature feature="clientPlans" />
        </main>
    )

    const activePlans = plans.filter(p => p.isActive)
    const serviceName = (id: string) => services.find(s => s.id === id)?.name

    return (
        <main className="space-y-8">
            <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="font-display text-3xl font-extrabold tracking-tight text-ink">{t("title")}</h1>
                    <p className="mt-1 text-sm text-foreground-muted">{t("description")}</p>
                    <p className="mt-1"><GuideLink page="monthlyPlan" /></p>
                </div>
                {canSell && (
                    <button onClick={openCreate} className={`${primaryButtonClass} flex items-center justify-center gap-2`}>
                        <Plus className="h-4 w-4" />
                        {t("addPlan")}
                    </button>
                )}
            </header>

            {!isLoading && !canSell && (
                <p className="rounded-lg border border-border bg-surface px-4 py-3 text-sm text-foreground-muted">
                    {t("keepNotice")}{" "}
                    <Link href="/dashboard/settings?tab=plan" className="font-medium text-link hover:underline">{tPaid("cta")}</Link>
                </p>
            )}

            {/* payment is manual for now */}
            <p className="flex gap-3 rounded-lg border border-primary-border bg-primary-light px-4 py-3 text-sm text-primary-dark">
                <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                {t("manualNotice")}
            </p>

            {/* how online bookings find the plan */}
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-surface px-5 py-4 shadow-sm">
                <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-primary" checked={linkOnly} disabled={!canSell}
                    onChange={e => toggleLinkOnly(e.target.checked)} />
                <span>
                    <span className="block text-sm font-medium text-foreground">{t("linkOnly.label")}</span>
                    <span className="mt-0.5 block text-sm text-foreground-muted">{linkOnly ? t("linkOnly.on") : t("linkOnly.off")}</span>
                </span>
            </label>

            {/* plans */}
            <section className="overflow-hidden rounded-xl border border-border bg-surface shadow-sm">
                <h2 className="border-b border-border px-6 py-4 font-display text-xl font-bold text-ink">{t("plansTitle")}</h2>
                {isLoading ? (
                    <div className="h-24 animate-pulse bg-border/40" />
                ) : plans.length === 0 ? (
                    <p className="px-6 py-10 text-center text-sm text-foreground-muted">{t("emptyPlans")}</p>
                ) : (
                    <ul className="divide-y divide-border">
                        {plans.map(p => (
                            <li key={p.id} className={`flex items-start gap-3 px-4 py-4 sm:items-center sm:px-6 ${p.isActive ? "" : "opacity-60"}`}>
                                <div className="min-w-0 flex-1">
                                    <p className="flex flex-wrap items-center gap-2 font-medium text-foreground">
                                        {p.name}
                                        {!p.isActive && (
                                            <span className="rounded-full border border-border px-2 py-0.5 text-xs font-medium text-foreground-muted">{t("inactive")}</span>
                                        )}
                                    </p>
                                    <p className="mt-0.5 text-sm text-foreground-muted">
                                        {[
                                            t("planLine", { price: money(p.price), period: p.period }),
                                            p.uses === null ? t("planUnlimited") : t("planUses", { uses: p.uses }),
                                            p.maxPerWeek !== null && t("planWeekly", { max: p.maxPerWeek }),
                                            p.commission && t("planCommission"),
                                            !p.noShowCounts && t("planNoShowFree"),
                                            p.serviceIds.map(serviceName).filter(Boolean).join(", "),
                                        ].filter(Boolean).join(" · ")}
                                    </p>
                                    <p className="mt-0.5 text-xs text-foreground-muted">{t("subscriberCount", { count: p.subscribers })}</p>
                                </div>
                                {p.isActive && (
                                    <div className="flex shrink-0 gap-1">
                                        {canSell && <button onClick={() => openEdit(p)} aria-label={t("editLabel", { name: p.name })}
                                            className="rounded-md p-2 text-foreground-muted transition-colors hover:bg-surface-hover hover:text-link cursor-pointer">
                                            <Edit className="h-4 w-4" />
                                        </button>}
                                        <button onClick={() => setToDelete(p)} aria-label={t("deleteLabel", { name: p.name })}
                                            className="rounded-md p-2 text-danger transition-colors hover:bg-danger-light cursor-pointer">
                                            <Trash className="h-4 w-4" />
                                        </button>
                                    </div>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </section>

            {/* subscribers */}
            <section className="overflow-hidden rounded-xl border border-border bg-surface shadow-sm">
                <div className="flex items-center justify-between gap-3 border-b border-border px-6 py-4">
                    <div>
                        <h2 className="font-display text-xl font-bold text-ink">{t("subscribersTitle")}</h2>
                        <p className="mt-0.5 text-sm text-foreground-muted">{t("subscribersHint")}</p>
                    </div>
                    {canSell && <button onClick={() => setSubModal(true)} disabled={activePlans.length === 0}
                        title={activePlans.length === 0 ? t("needPlanFirst") : undefined}
                        className={`${secondaryButtonClass} disabled:cursor-not-allowed disabled:opacity-50`}>
                        <Plus className="h-4 w-4" />
                        {t("addSubscriber")}
                    </button>}
                </div>
                {isLoading ? (
                    <div className="h-24 animate-pulse bg-border/40" />
                ) : subscribers.length === 0 ? (
                    <p className="px-6 py-10 text-center text-sm text-foreground-muted">{t("emptySubscribers")}</p>
                ) : (
                    <ul className="divide-y divide-border">
                        {subscribers.map(s => (
                            <li key={s.id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:px-6">
                                <div className="min-w-0 flex-1">
                                    <button type="button" onClick={() => setOpenId(s.id)}
                                        className="group inline-flex items-center gap-1 text-left font-medium text-link underline decoration-link/40 underline-offset-4 transition-colors hover:decoration-link cursor-pointer">
                                        {s.clientName}
                                        <ChevronRight className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                                    </button>
                                    <p className="text-sm text-foreground-muted">
                                        {s.planName} · {t("monthRange", { period: s.period, from: shortDate(s.periodStart), to: shortDate(s.periodEnd) })}
                                    </p>
                                </div>
                                <p className={`text-sm tabular-nums ${s.uses !== null && s.used >= s.uses ? "font-semibold text-danger" : "text-foreground"}`}>
                                    {s.uses === null ? t("usageUnlimited", { used: s.used }) : t("usage", { used: s.used, total: s.uses })}
                                </p>
                                <div className="flex flex-wrap items-center gap-2">
                                    {s.paid ? (
                                        <>
                                            <span className="rounded-full bg-primary-light px-2.5 py-1 text-xs font-semibold text-link">{t("paid")}</span>
                                            <button disabled={busy === s.id}
                                                onClick={() => act(s, `/api/v1/client-subscriptions/${s.id}/payment`, "DELETE", t("toasts.unpaid"))}
                                                className="text-xs text-foreground-muted underline-offset-2 hover:text-foreground hover:underline cursor-pointer disabled:opacity-50">
                                                {t("undoPaid")}
                                            </button>
                                        </>
                                    ) : (
                                        <>
                                            <span className="rounded-full bg-danger-light px-2.5 py-1 text-xs font-semibold text-danger">{t("unpaid")}</span>
                                            <button disabled={busy === s.id}
                                                onClick={() => act(s, `/api/v1/client-subscriptions/${s.id}/payment`, "POST", t("toasts.paid", { price: money(s.price) }))}
                                                className={primaryButtonClass}>
                                                {t("markPaid")}
                                            </button>
                                        </>
                                    )}
                                    {slug && (
                                        <span className="flex items-center gap-0.5 border-l border-border pl-2">
                                            <button onClick={() => copyLink(s)} aria-label={t("copyLink", { name: s.clientName })} title={t("copyLink", { name: s.clientName })}
                                                className="rounded-md p-2 text-foreground-muted transition-colors hover:bg-surface-hover hover:text-link cursor-pointer">
                                                <Copy className="h-4 w-4" />
                                            </button>
                                            <button onClick={() => sendLink(s)} aria-label={t("sendLink", { name: s.clientName })} title={t("sendLink", { name: s.clientName })}
                                                className="rounded-md p-2 text-foreground-muted transition-colors hover:bg-surface-hover hover:text-link cursor-pointer">
                                                <MessageCircle className="h-4 w-4" />
                                            </button>
                                            <button disabled={busy === s.id} onClick={() => act(s, `/api/v1/client-subscriptions/${s.id}/link`, "POST", t("toasts.newLink"))}
                                                aria-label={t("newLink", { name: s.clientName })} title={t("newLink", { name: s.clientName })}
                                                className="rounded-md p-2 text-foreground-muted transition-colors hover:bg-surface-hover hover:text-link cursor-pointer disabled:opacity-50">
                                                <RefreshCw className="h-4 w-4" />
                                            </button>
                                        </span>
                                    )}
                                    <button onClick={() => setToCancel(s)} aria-label={t("cancelLabel", { name: s.clientName })}
                                        className="rounded-md p-2 text-foreground-muted transition-colors hover:bg-danger-light hover:text-danger cursor-pointer">
                                        <X className="h-4 w-4" />
                                    </button>
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </section>

            {planModal && (
                <section className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-sm sm:items-center sm:p-4">
                    <div ref={planRef} className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-border bg-surface shadow-2xl sm:rounded-2xl">
                        <SheetHandle {...planDrag} />
                        <div {...planDrag} className="flex items-center justify-between border-b border-border px-6 pt-2 pb-5 sm:p-6">
                            <h2 className="font-display text-2xl font-bold text-ink">{editingId ? t("editTitle") : t("newTitle")}</h2>
                            <button onClick={() => setPlanModal(false)} aria-label={tCommon("close")}
                                className="hidden text-foreground-muted transition-colors hover:text-foreground cursor-pointer sm:block">
                                <X className="h-5 w-5" />
                            </button>
                        </div>
                        <form onSubmit={savePlan} className="space-y-4 p-6">
                            <Field label={t("fields.name")} htmlFor="plan-name">
                                <input id="plan-name" required maxLength={80} className={inputClass} placeholder={t("fields.namePlaceholder")}
                                    value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
                            </Field>
                            <div className="grid grid-cols-2 gap-4">
                                <Field label={t("fields.period")} htmlFor="plan-period">
                                    <select id="plan-period" className={inputClass} value={form.period}
                                        onChange={e => setForm({ ...form, period: e.target.value as Period })}>
                                        {PERIODS.map(p => <option key={p} value={p}>{t(`fields.periods.${p}`)}</option>)}
                                    </select>
                                </Field>
                                <Field label={t("fields.price")} htmlFor="plan-price">
                                    <MoneyInput currency={currency} id="plan-price" required className={inputClass} placeholder="120"
                                        value={form.price} onChange={e => setForm({ ...form, price: e.target.value })} />
                                </Field>
                            </div>
                            <div className="space-y-2">
                                {form.uses !== null && (
                                    <Field label={t("fields.uses", { period: form.period })} htmlFor="plan-uses">
                                        <input id="plan-uses" type="number" min={1} max={60} required className={inputClass}
                                            value={form.uses} onChange={e => setForm({ ...form, uses: Number(e.target.value) })} />
                                    </Field>
                                )}
                                <label className="flex cursor-pointer items-center gap-2.5 text-sm text-foreground">
                                    <input type="checkbox" className="h-4 w-4 accent-primary" checked={form.uses === null}
                                        onChange={e => setForm({ ...form, uses: e.target.checked ? null : 4 })} />
                                    {t("fields.unlimited")}
                                </label>
                            </div>
                            <fieldset>
                                <legend className="mb-2 text-sm font-medium text-foreground">{t("fields.services")}</legend>
                                {services.length === 0 ? (
                                    <p className="text-sm text-foreground-muted">{t("noServices")}</p>
                                ) : (
                                    <div className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-border p-2">
                                        {services.map(s => (
                                            <label key={s.id} className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm text-foreground hover:bg-surface-hover">
                                                <input type="checkbox" className="h-4 w-4 accent-primary"
                                                    checked={form.serviceIds.includes(s.id)}
                                                    onChange={e => setForm({
                                                        ...form,
                                                        serviceIds: e.target.checked ? [...form.serviceIds, s.id] : form.serviceIds.filter(id => id !== s.id),
                                                    })} />
                                                {s.name}
                                            </label>
                                        ))}
                                    </div>
                                )}
                            </fieldset>
                            <details className="rounded-lg border border-border" open={editingId !== null && hasCustomOptions(form)}>
                                <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-foreground">
                                    {t("moreOptions")}
                                    <span className="block text-xs font-normal text-foreground-muted">{t("moreOptionsHint")}</span>
                                </summary>
                                <div className="space-y-4 border-t border-border p-4">
                                    <OptionCheck checked={form.maxPerWeek !== null} label={t("fields.weeklyCap")} hint={t("fields.weeklyCapHint")}
                                        onChange={v => setForm({ ...form, maxPerWeek: v ? 1 : null })} />
                                    {form.maxPerWeek !== null && (
                                        <Field label={t("fields.weeklyCapLabel")} htmlFor="plan-weekly">
                                            <input id="plan-weekly" type="number" min={1} max={7} required className={inputClass}
                                                value={form.maxPerWeek} onChange={e => setForm({ ...form, maxPerWeek: Number(e.target.value) })} />
                                        </Field>
                                    )}
                                    <OptionCheck checked={form.commission} label={t("fields.commission")} hint={t("fields.commissionHint")}
                                        onChange={v => setForm({ ...form, commission: v })} />
                                    <OptionCheck checked={form.noShowCounts} label={t("fields.noShow")} hint={t("fields.noShowHint")}
                                        onChange={v => setForm({ ...form, noShowCounts: v })} />
                                </div>
                            </details>
                            <div className="flex justify-end gap-3 pt-4">
                                <button type="button" onClick={() => setPlanModal(false)} className={secondaryButtonClass}>{tCommon("cancel")}</button>
                                <button type="submit" disabled={isSaving} className={primaryButtonClass}>
                                    {isSaving ? tCommon("saving") : tCommon("save")}
                                </button>
                            </div>
                        </form>
                    </div>
                </section>
            )}

            {subModal && (
                <SubscribeModal
                    plans={activePlans}
                    money={money}
                    onClose={() => setSubModal(false)}
                    onDone={() => { setSubModal(false); reload() }}
                />
            )}

            {toDelete && (
                <Confirm
                    title={t("confirmDelete.title", { name: toDelete.name })}
                    body={toDelete.subscribers > 0 ? t("confirmDelete.bodyInUse") : t("confirmDelete.body")}
                    confirm={t("confirmDelete.confirm")}
                    cancel={tCommon("cancel")}
                    onConfirm={() => deletePlan(toDelete)}
                    onCancel={() => setToDelete(null)}
                />
            )}

            {openId && subscribers.some(s => s.id === openId) && (() => {
                const s = subscribers.find(x => x.id === openId)!
                return (
                    <SubscriberModal
                        sub={s}
                        link={slug ? personalLink(s) : ""}
                        busy={busy === s.id}
                        money={money}
                        shortDate={shortDate}
                        onClose={() => setOpenId(null)}
                        onPaid={() => act(s, `/api/v1/client-subscriptions/${s.id}/payment`, "POST", t("toasts.paid", { price: money(s.price) }))}
                        onUnpaid={() => act(s, `/api/v1/client-subscriptions/${s.id}/payment`, "DELETE", t("toasts.unpaid"))}
                        onCopy={() => copyLink(s)}
                        onSend={() => sendLink(s)}
                        onNewLink={() => act(s, `/api/v1/client-subscriptions/${s.id}/link`, "POST", t("toasts.newLink"))}
                        onCancel={() => { setOpenId(null); setToCancel(s) }}
                    />
                )
            })()}

            {toCancel && (
                <Confirm
                    title={t("confirmCancel.title", { name: toCancel.clientName })}
                    body={t("confirmCancel.body")}
                    confirm={t("confirmCancel.confirm")}
                    cancel={tCommon("cancel")}
                    onConfirm={() => {
                        const s = toCancel
                        setToCancel(null)
                        act(s, `/api/v1/clients/${s.clientId}/plan`, "DELETE", t("toasts.canceled"))
                    }}
                    onCancel={() => setToCancel(null)}
                />
            )}
        </main>
    )
}

// pick a client (search), a plan and the start day
// the options under "More options" differ from the defaults
function hasCustomOptions(f: PlanOptions) {
    return f.maxPerWeek !== null || f.commission || !f.noShowCounts
}

function OptionCheck({ checked, label, hint, onChange }: {
    checked: boolean
    label: string
    hint: string
    onChange: (v: boolean) => void
}) {
    return (
        <label className="flex cursor-pointer items-start gap-2.5">
            <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-primary" checked={checked} onChange={e => onChange(e.target.checked)} />
            <span>
                <span className="block text-sm text-foreground">{label}</span>
                <span className="block text-xs text-foreground-muted">{hint}</span>
            </span>
        </label>
    )
}

function SubscribeModal({ plans, money, onClose, onDone }: {
    plans: Plan[]
    money: (v: number) => string
    onClose: () => void
    onDone: () => void
}) {
    const t = useTranslations("clientPlans")
    const tCommon = useTranslations("common")
    const apiError = useApiError()
    const { sheetRef, dragProps } = useSheetDrag(onClose)

    const [query, setQuery] = useState("")
    const [results, setResults] = useState<Client[]>([])
    const [client, setClient] = useState<Client | null>(null)
    const [planId, setPlanId] = useState(plans[0]?.id ?? "")
    const [startedOn, setStartedOn] = useState("") // empty = today
    const [isSaving, setIsSaving] = useState(false)

    // search as the owner types (debounced)
    useEffect(() => {
        if (client || query.trim().length < 2) return
        const timer = setTimeout(async () => {
            try {
                const res = await apiFetch(`/api/v1/clients?limit=8&q=${encodeURIComponent(query.trim())}`)
                if (res.ok) setResults((await res.json()).items)
            } catch {
                // the list just stays as it was
            }
        }, 250)
        return () => clearTimeout(timer)
    }, [query, client])

    async function save(e: React.FormEvent) {
        e.preventDefault()
        if (!client) return toast.error(t("validation.clientRequired"))
        setIsSaving(true)
        try {
            const res = await apiFetch(`/api/v1/clients/${client.id}/plan`, {
                method: "POST",
                body: JSON.stringify({ planId, startedOn }),
            })
            if (!res.ok) {
                toast.error(apiError(await res.json().catch(() => null), tCommon("unexpectedError")))
                return
            }
            toast.success(t("toasts.subscribed", { name: client.name }))
            onDone()
        } catch {
            toast.error(tCommon("unexpectedError"))
        } finally {
            setIsSaving(false)
        }
    }

    return (
        <section className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-sm sm:items-center sm:p-4">
            <div ref={sheetRef} className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-border bg-surface shadow-2xl sm:rounded-2xl">
                <SheetHandle {...dragProps} />
                <div {...dragProps} className="flex items-center justify-between border-b border-border px-6 pt-2 pb-5 sm:p-6">
                    <h2 className="font-display text-2xl font-bold text-ink">{t("addSubscriber")}</h2>
                    <button onClick={onClose} aria-label={tCommon("close")}
                        className="hidden text-foreground-muted transition-colors hover:text-foreground cursor-pointer sm:block">
                        <X className="h-5 w-5" />
                    </button>
                </div>
                <form onSubmit={save} className="space-y-4 p-6">
                    <Field label={t("fields.client")} htmlFor="sub-client">
                        {client ? (
                            <div className="flex items-center justify-between rounded-lg border border-border bg-background px-4 py-2.5 text-sm">
                                <span className="text-foreground">{client.name}</span>
                                <button type="button" onClick={() => { setClient(null); setQuery("") }}
                                    className="text-link hover:underline cursor-pointer">{t("change")}</button>
                            </div>
                        ) : (
                            <>
                                <input id="sub-client" autoComplete="off" className={inputClass} placeholder={t("fields.clientPlaceholder")}
                                    value={query} onChange={e => setQuery(e.target.value)} />
                                {query.trim().length >= 2 && results.length > 0 && (
                                    <ul className="mt-1 max-h-48 overflow-y-auto rounded-lg border border-border">
                                        {results.map(c => (
                                            <li key={c.id}>
                                                <button type="button" onClick={() => { setClient(c); setResults([]) }}
                                                    className="flex w-full justify-between gap-3 px-4 py-2 text-left text-sm text-foreground hover:bg-surface-hover cursor-pointer">
                                                    <span>{c.name}</span>
                                                    <span className="text-foreground-muted">{c.phone}</span>
                                                </button>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </>
                        )}
                    </Field>
                    <Field label={t("fields.plan")} htmlFor="sub-plan">
                        <select id="sub-plan" className={inputClass} value={planId} onChange={e => setPlanId(e.target.value)}>
                            {plans.map(p => (
                                <option key={p.id} value={p.id}>{p.name} ({money(p.price)})</option>
                            ))}
                        </select>
                    </Field>
                    <Field label={t("fields.startedOn")} htmlFor="sub-start" hint={t("fields.startedOnHint")}>
                        <input id="sub-start" type="date" className={inputClass} value={startedOn} onChange={e => setStartedOn(e.target.value)} />
                    </Field>
                    <div className="flex justify-end gap-3 pt-4">
                        <button type="button" onClick={onClose} className={secondaryButtonClass}>{tCommon("cancel")}</button>
                        <button type="submit" disabled={isSaving} className={primaryButtonClass}>
                            {isSaving ? tCommon("saving") : t("subscribe")}
                        </button>
                    </div>
                </form>
            </div>
        </section>
    )
}

function Confirm({ title, body, confirm, cancel, onConfirm, onCancel }: {
    title: string; body: string; confirm: string; cancel: string; onConfirm: () => void; onCancel: () => void
}) {
    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-2xl">
                <h3 className="font-display text-2xl font-bold text-ink">{title}</h3>
                <p className="mt-2 text-sm text-foreground-muted">{body}</p>
                <div className="mt-6 flex justify-end gap-3">
                    <button onClick={onCancel} className={secondaryButtonClass}>{cancel}</button>
                    <button onClick={onConfirm}
                        className="rounded-lg bg-danger px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-danger-hover active:scale-95 cursor-pointer">
                        {confirm}
                    </button>
                </div>
            </div>
        </div>
    )
}

// everything about one subscriber, spelled out: this month, the payment, the personal link, ending the plan
function SubscriberModal({ sub, link, busy, money, shortDate, onClose, onPaid, onUnpaid, onCopy, onSend, onNewLink, onCancel }: {
    sub: Subscriber
    link: string
    busy: boolean
    money: (v: number) => string
    shortDate: (d: string) => string
    onClose: () => void
    onPaid: () => void
    onUnpaid: () => void
    onCopy: () => void
    onSend: () => void
    onNewLink: () => void
    onCancel: () => void
}) {
    const t = useTranslations("clientPlans.details")
    const tCommon = useTranslations("common")
    const { sheetRef, dragProps } = useSheetDrag(onClose)
    const full = sub.uses !== null && sub.used >= sub.uses

    return (
        <section className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-sm sm:items-center sm:p-4">
            <div ref={sheetRef} className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-border bg-surface shadow-2xl sm:rounded-2xl">
                <SheetHandle {...dragProps} />
                <div {...dragProps} className="flex items-start justify-between gap-4 border-b border-border px-6 pt-2 pb-5 sm:p-6">
                    <div>
                        <h2 className="font-display text-2xl font-bold text-ink">{sub.clientName}</h2>
                        <p className="mt-0.5 text-sm text-foreground-muted">{t("planOf", { plan: sub.planName, price: money(sub.price), period: sub.period })}</p>
                    </div>
                    <button onClick={onClose} aria-label={tCommon("close")}
                        className="hidden text-foreground-muted transition-colors hover:text-foreground cursor-pointer sm:block">
                        <X className="h-5 w-5" />
                    </button>
                </div>

                <div className="divide-y divide-border">
                    {/* this plan month */}
                    <div className="space-y-3 p-6">
                        <h3 className="font-display text-xl font-bold text-ink">{t("monthTitle", { period: sub.period, from: shortDate(sub.periodStart), to: shortDate(sub.periodEnd) })}</h3>
                        <p className={`text-sm ${full ? "font-semibold text-danger" : "text-foreground"}`}>
                            {sub.uses === null
                                ? t("usesUnlimited", { used: sub.used, period: sub.period })
                                : full
                                    ? t("usesFull", { total: sub.uses, period: sub.period })
                                    : t("usesLeft", { used: sub.used, total: sub.uses, left: sub.uses - sub.used, period: sub.period })}
                        </p>
                        {sub.paid ? (
                            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-primary-light px-4 py-3">
                                <p className="text-sm font-medium text-link">{t("paidText", { period: sub.period })}</p>
                                <button disabled={busy} onClick={onUnpaid} className="text-sm text-foreground-muted underline-offset-2 hover:text-foreground hover:underline cursor-pointer disabled:opacity-50">
                                    {t("undoPaid")}
                                </button>
                            </div>
                        ) : (
                            <div className="space-y-3 rounded-lg bg-danger-light px-4 py-3">
                                <p className="text-sm font-medium text-danger">{t("unpaidText", { period: sub.period })}</p>
                                <button disabled={busy} onClick={onPaid} className={`${primaryButtonClass} w-full`}>
                                    {t("markPaid", { price: money(sub.price) })}
                                </button>
                                <p className="text-xs text-foreground-muted">{t("markPaidHint")}</p>
                            </div>
                        )}
                    </div>

                    {/* the personal booking link */}
                    {link && (
                        <div className="space-y-3 p-6">
                            <h3 className="font-display text-xl font-bold text-ink">{t("linkTitle")}</h3>
                            <p className="text-sm text-foreground-muted">{t("linkText")}</p>
                            <p className="break-all rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground-muted">{link}</p>
                            <div className="grid gap-2 sm:grid-cols-2">
                                <button onClick={onSend} className={`${primaryButtonClass} flex items-center justify-center gap-2`}>
                                    <MessageCircle className="h-4 w-4" aria-hidden="true" />
                                    {t("send")}
                                </button>
                                <button onClick={onCopy} className={secondaryButtonClass}>
                                    <Copy className="h-4 w-4" aria-hidden="true" />
                                    {t("copy")}
                                </button>
                            </div>
                            <button disabled={busy} onClick={onNewLink}
                                className="flex items-center gap-2 text-sm text-foreground-muted hover:text-foreground cursor-pointer disabled:opacity-50">
                                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                                {t("newLink")}
                            </button>
                            <p className="text-xs text-foreground-muted">{t("newLinkHint")}</p>
                        </div>
                    )}

                    {/* ending the plan */}
                    <div className="p-6">
                        <button onClick={onCancel} className="text-sm font-medium text-danger hover:underline cursor-pointer">
                            {t("endPlan")}
                        </button>
                        <p className="mt-1 text-xs text-foreground-muted">{t("endPlanHint", { date: shortDate(sub.startedOn) })}</p>
                    </div>
                </div>
            </div>
        </section>
    )
}
