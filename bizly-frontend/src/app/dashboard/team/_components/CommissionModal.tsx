'use client'

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useLocale, useTranslations } from "next-intl"
import { toast } from "sonner"
import { Trash, X } from "lucide-react"
import GuideLink from "@/components/GuideLink"
import { useDialogA11y } from "@/components/ui/useDialogA11y"
import { apiFetch } from "@/lib/api"
import { useApiError } from "@/lib/apiError"
import { Field, inputClass, primaryButtonClass, secondaryButtonClass } from "../../settings/_components/ui"

type Option = { id: string; name: string }
type Detail = {
    can_add_rules: boolean // without it (smaller plan) the saved exceptions can only be removed
    rules: { service_id: string | null; product_id: string | null; name: string; percent: number }[]
    services: Option[]
    products: Option[]
}
type Kind = "service" | "product"
type Rule = { kind: Kind; id: string; name: string; percent: string }

// first day of the current month on the user's clock, YYYY-MM-DD
function monthStart() {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`
}

// null when it isn't a percentage
function parsePercent(text: string) {
    const value = Number(text.trim().replace(",", "."))
    return text.trim() === "" || Number.isNaN(value) || value < 0 || value > 100 ? null : value
}

// One professional's commission: the general rate and the services and products that pay another one.
export default function CommissionModal({ member, teamSize, onClose, onSaved }: {
    member: { id: string; name: string; commission_percent: number }
    teamSize: number
    onClose: () => void
    onSaved: (percent: number) => void
}) {
    const t = useTranslations("team.commission")
    const tCommon = useTranslations("common")
    const formRef = useRef<HTMLFormElement>(null)
    useDialogA11y(formRef, onClose)
    const locale = useLocale()
    const apiError = useApiError()
    const toText = (value: number) => String(value).replace(".", locale.startsWith("pt") ? "," : ".")

    const [percent, setPercent] = useState(toText(member.commission_percent))
    const [detail, setDetail] = useState<Detail | null>(null)
    const [loadFailed, setLoadFailed] = useState(false)
    const [rules, setRules] = useState<Rule[]>([])
    const [forAll, setForAll] = useState(false)
    const [applyThisMonth, setApplyThisMonth] = useState(true)
    const [isSaving, setIsSaving] = useState(false)

    useEffect(() => {
        let ignore = false
        apiFetch(`/api/v1/team/members/${member.id}/commission`)
            .then(async res => {
                if (!res.ok) throw new Error()
                const data: Detail = await res.json()
                if (ignore) return
                setDetail(data)
                setRules(data.rules.map(r => ({
                    kind: r.service_id ? "service" : "product", id: (r.service_id ?? r.product_id)!, name: r.name, percent: toText(r.percent),
                })))
            })
            .catch(() => { if (!ignore) setLoadFailed(true) })
        return () => { ignore = true }
        // toText only changes with the language, which reloads the page
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [member.id])

    const free = (kind: Kind, options: Option[]) => options.filter(o => !rules.some(r => r.kind === kind && r.id === o.id))
    const freeServices = free("service", detail?.services ?? [])
    const freeProducts = free("product", detail?.products ?? [])

    function addRule(value: string) {
        const [kind, id] = value.split(":") as [Kind, string]
        const option = (kind === "service" ? freeServices : freeProducts).find(o => o.id === id)
        if (!option) return
        setRules(prev => [...prev, { kind, id, name: option.name, percent: "" }])
        requestAnimationFrame(() => document.getElementById(`rule-${id}`)?.focus())
    }

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault()
        const value = parsePercent(percent)
        const wrong = rules.find(r => parsePercent(r.percent) === null)
        if (value === null || wrong) {
            toast.error(wrong && value !== null ? t("rules.invalid", { name: wrong.name }) : t("invalid"))
            return
        }
        setIsSaving(true)
        try {
            const res = await apiFetch(`/api/v1/team/members/${member.id}/commission`, {
                method: "PUT",
                body: JSON.stringify({
                    percent: value,
                    apply_from: applyThisMonth ? monthStart() : "",
                    // not loaded: leave the saved exceptions alone
                    ...(detail && {
                        rules: rules.map(r => ({ [`${r.kind}_id`]: r.id, percent: parsePercent(r.percent) })),
                        rules_for_all: forAll && detail.can_add_rules,
                    }),
                }),
            })
            const data = await res.json().catch(() => null)
            if (!res.ok) {
                toast.error(apiError(data, tCommon("unexpectedError")))
                return
            }
            const saved: number = data.commission_percent
            onSaved(saved)
            const formatted = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(saved)
            const recalculated = data.recalculated > 0 ? ` ${t("recalculated", { count: data.recalculated })}` : ""
            toast.success(t("saved", { name: member.name, percent: formatted }) + recalculated)
            onClose()
        } catch {
            toast.error(tCommon("unexpectedError"))
        } finally {
            setIsSaving(false)
        }
    }

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
            <form ref={formRef} onSubmit={handleSubmit} role="dialog" aria-modal="true" aria-labelledby="commission-title"
                className="max-h-full w-full max-w-md space-y-4 overflow-y-auto rounded-2xl border border-border bg-surface p-6 shadow-2xl">
                <div className="flex items-start justify-between gap-4">
                    <div>
                        <h3 id="commission-title" className="font-display text-2xl font-bold text-ink">{t("title", { name: member.name })}</h3>
                        <p className="mt-1 text-sm text-foreground-muted">{t("body")}</p>
                    </div>
                    <button type="button" onClick={onClose} aria-label={tCommon("close")}
                        className="rounded-md p-1 text-foreground-muted hover:text-foreground cursor-pointer">
                        <X className="h-5 w-5" />
                    </button>
                </div>
                <Field label={t("percent")} htmlFor="commission-percent">
                    <input id="commission-percent" inputMode="decimal" autoFocus required className={inputClass}
                        value={percent} onChange={e => setPercent(e.target.value)} />
                </Field>
                <GuideLink page="commission" />

                <section aria-labelledby="commission-rules" className="space-y-3 border-t border-border pt-4">
                    <div>
                        <h4 id="commission-rules" className="text-sm font-semibold text-foreground">{t("rules.title")}</h4>
                        <p className="mt-0.5 text-xs text-foreground-muted">
                            {loadFailed ? t("rules.loadFailed") : detail && !detail.can_add_rules ? (
                                <>
                                    {t(rules.length > 0 ? "rules.lockedKeep" : "rules.locked")}{" "}
                                    <Link href="/dashboard/settings?tab=plan" className="font-medium text-link hover:underline">{t("rules.seePlans")}</Link>
                                </>
                            ) : t("rules.hint")}
                        </p>
                    </div>
                    {!detail && !loadFailed && <div className="h-10 animate-pulse rounded-lg bg-border" />}
                    {rules.length > 0 && (
                        <ul className="space-y-2">
                            {rules.map(r => (
                                <li key={`${r.kind}:${r.id}`} className="flex items-center gap-2">
                                    <label htmlFor={`rule-${r.id}`} className="min-w-0 flex-1 text-sm text-foreground">
                                        <span className="block truncate">{r.name}</span>
                                        <span className="block text-xs text-foreground-muted">{t(`rules.${r.kind}`)}</span>
                                    </label>
                                    <div className="relative w-24 shrink-0">
                                        <input id={`rule-${r.id}`} inputMode="decimal" required disabled={!detail?.can_add_rules}
                                            className={`${inputClass} pr-8 text-right tabular-nums`} value={r.percent}
                                            onChange={e => setRules(prev => prev.map(x => (x === r ? { ...x, percent: e.target.value } : x)))} />
                                        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-foreground-muted" aria-hidden="true">%</span>
                                    </div>
                                    <button type="button" onClick={() => setRules(prev => prev.filter(x => x !== r))} aria-label={t("rules.remove", { name: r.name })}
                                        className="rounded-md p-2 text-red-500 transition-colors hover:bg-red-500/10 cursor-pointer">
                                        <Trash className="h-4 w-4" />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                    {detail?.can_add_rules && (
                        <>
                            {freeServices.length + freeProducts.length > 0 && (
                                <select value="" onChange={e => addRule(e.target.value)} aria-label={t("rules.add")} className={`${inputClass} cursor-pointer`}>
                                    <option value="" disabled>{t("rules.add")}</option>
                                    {freeServices.length > 0 && (
                                        <optgroup label={t("rules.services")}>
                                            {freeServices.map(o => <option key={o.id} value={`service:${o.id}`}>{o.name}</option>)}
                                        </optgroup>
                                    )}
                                    {freeProducts.length > 0 && (
                                        <optgroup label={t("rules.products")}>
                                            {freeProducts.map(o => <option key={o.id} value={`product:${o.id}`}>{o.name}</option>)}
                                        </optgroup>
                                    )}
                                </select>
                            )}
                            {teamSize > 1 && (rules.length > 0 || detail.rules.length > 0) && (
                                <label className="flex items-start gap-2 text-sm text-foreground">
                                    <input type="checkbox" className="mt-0.5" checked={forAll} onChange={e => setForAll(e.target.checked)} />
                                    <span>
                                        {t("rules.forAll")}
                                        <span className="block text-xs text-foreground-muted">{t("rules.forAllHint")}</span>
                                    </span>
                                </label>
                            )}
                        </>
                    )}
                </section>

                <label className="flex items-start gap-2 border-t border-border pt-4 text-sm text-foreground">
                    <input type="checkbox" className="mt-0.5" checked={applyThisMonth} onChange={e => setApplyThisMonth(e.target.checked)} />
                    <span>
                        {t("applyThisMonth")}
                        <span className="block text-xs text-foreground-muted">{t("applyHint")}</span>
                    </span>
                </label>
                <div className="flex justify-end gap-3">
                    <button type="button" onClick={onClose} className={secondaryButtonClass}>{tCommon("cancel")}</button>
                    <button type="submit" disabled={isSaving || (!detail && !loadFailed)} className={primaryButtonClass}>
                        {isSaving ? tCommon("saving") : tCommon("save")}
                    </button>
                </div>
            </form>
        </div>
    )
}
