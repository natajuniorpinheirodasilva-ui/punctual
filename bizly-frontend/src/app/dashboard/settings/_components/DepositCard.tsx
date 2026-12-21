'use client'

import Link from "next/link"
import { useState } from "react"
import { toast } from "sonner"
import { useLocale, useTranslations } from "next-intl"
import { ChevronDown, ChevronRight, ShieldCheck, X } from "lucide-react"
import { apiFetch } from "@/lib/api"
import { useApiError } from "@/lib/apiError"
import { Card, Field, inputClass, primaryButtonClass } from "./ui"

export type DepositSettings = {
    enabled: boolean
    kind: "PERCENT" | "FIXED"
    percent: number
    amount: number
    minutes: number // how long the client has to pay
    keyType: "" | "CNPJ" | "EMAIL" | "PHONE" | "RANDOM" // never CPF: Punctual keeps no CPF
    key: string
    name: string
    city: string
}

const KEY_TYPES = ["RANDOM", "EMAIL", "PHONE", "CNPJ"] as const
// a type this screen doesn't offer (an old CPF key) starts over on the random key
const knownType = (k: string): DepositSettings["keyType"] => ((KEY_TYPES as readonly string[]).includes(k) ? k as DepositSettings["keyType"] : "RANDOM")
const MINUTES = [15, 30, 60, 120, 240, 720, 1440]
const EXAMPLE_PRICE = 50
// number fields without the browser's arrows (they hide the digits in a narrow box)
const noSpin = "[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
// what the owner closed stays closed on this device
const INTRO_KEY = "punctual-deposit-example-closed"
const HOW_KEY = "punctual-deposit-how"
const readStore = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
const writeStore = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* storage blocked */ } }

// Deposit by Pix: the client pays part of the price to the business's own key when booking online, and the
// team marks it received. Punctual never touches the money. `onSaved` gets the whole booking settings back.
export default function DepositCard({ value, allowed, onSaved }: {
    value: DepositSettings
    allowed: boolean
    onSaved: (settings: unknown) => void
}) {
    const t = useTranslations("settings.booking.deposit")
    const tCommon = useTranslations("common")
    const locale = useLocale()
    const apiError = useApiError()
    const [d, setD] = useState<DepositSettings>({ ...value, keyType: knownType(value.keyType), amount: value.amount || 20 })
    const [saving, setSaving] = useState(false)
    const [more, setMore] = useState(knownType(value.keyType) !== "RANDOM") // other key types shown
    const [introClosed, setIntroClosed] = useState(() => readStore(INTRO_KEY) === "1")
    // the tutorial starts open until a key is saved, unless the owner chose otherwise
    const [howOpen, setHowOpen] = useState(() => { const v = readStore(HOW_KEY); return v ? v === "open" : !value.key })

    const money = (n: number) => new Intl.NumberFormat(locale, { style: "currency", currency: "BRL" }).format(n)
    const example = d.kind === "FIXED" ? Math.min(d.amount || 0, EXAMPLE_PRICE) : Math.round(EXAMPLE_PRICE * (d.percent || 0)) / 100
    const timeLabel = (m: number) => (m < 60 ? t("minutes", { count: m }) : m < 1440 ? t("hours", { count: m / 60 }) : t("day"))

    async function save() {
        setSaving(true)
        try {
            const res = await apiFetch("/api/v1/settings/booking/deposit", { method: "PUT", body: JSON.stringify(d) })
            const data = await res.json().catch(() => null)
            if (!res.ok) {
                toast.error(apiError(data, t("saveFailed")))
                return
            }
            setD({ ...data.deposit, keyType: knownType(data.deposit.keyType), amount: data.deposit.amount || 20 })
            onSaved(data)
            toast.success(t("saved"))
        } catch {
            toast.error(tCommon("unexpectedError"))
        } finally {
            setSaving(false)
        }
    }

    // a fixed example, so the idea is clear before any setting
    const intro = introClosed ? null : (
        <div className="flex items-start gap-2 rounded-lg bg-primary-light py-3 pl-4 pr-2 text-sm leading-relaxed text-foreground">
            <p className="flex-1">{t("introExample", { price: money(50), percent: 30, deposit: money(15), rest: money(35) })}</p>
            <button type="button" aria-label={tCommon("close")} title={tCommon("close")}
                onClick={() => { setIntroClosed(true); writeStore(INTRO_KEY, "1") }}
                className="-my-1 rounded-md p-1 text-foreground-muted transition-colors hover:bg-surface-hover hover:text-foreground cursor-pointer">
                <X className="h-4 w-4" aria-hidden="true" />
            </button>
        </div>
    )

    if (!allowed) {
        return (
            <Card title={t("title")} description={t("description")}>
                {intro}
                <p className={`${intro ? "mt-4 " : ""}text-sm text-foreground-muted`}>
                    {t("locked")}{" "}
                    <Link href="/dashboard/settings?tab=plan" className="font-medium text-link hover:underline">{t("seePlans")}</Link>
                </p>
            </Card>
        )
    }

    return (
        <Card
            title={t("title")}
            description={t("description")}
            footer={<button onClick={save} disabled={saving} className={primaryButtonClass}>{saving ? tCommon("saving") : t("save")}</button>}
        >
            <div className="space-y-6">
                {intro}
                <details open={howOpen} className="group rounded-lg border border-border bg-background"
                    onToggle={e => { const open = e.currentTarget.open; setHowOpen(open); writeStore(HOW_KEY, open ? "open" : "closed") }}>
                    <summary className="flex cursor-pointer select-none list-none items-center justify-between gap-2 px-4 py-3 text-sm font-semibold text-foreground [&::-webkit-details-marker]:hidden">
                        {t("howTitle")}
                        <ChevronDown className="h-4 w-4 shrink-0 text-foreground-muted transition-transform group-open:rotate-180" aria-hidden="true" />
                    </summary>
                    <ol className="space-y-3 px-4 pb-4 text-sm text-foreground-muted">
                        {(["step1", "step2", "step3", "step4", "step5"] as const).map((step, i) => (
                            <li key={step} className="flex gap-3">
                                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-link">{i + 1}</span>
                                <span className="pt-0.5 leading-relaxed">{t(`how.${step}`)}</span>
                            </li>
                        ))}
                    </ol>
                    <p className="border-t border-border px-4 py-3 text-xs leading-relaxed text-foreground-muted">{t("howMoney")}</p>
                </details>

                <label className="flex cursor-pointer items-start gap-3">
                    <input type="checkbox" className="mt-1 h-4 w-4 accent-primary" checked={d.enabled} onChange={e => setD({ ...d, enabled: e.target.checked })} />
                    <span>
                        <span className="block text-sm font-medium text-foreground">{t("enable")}</span>
                        <span className="block text-xs text-foreground-muted">{t("enableHint")}</span>
                    </span>
                </label>

                <div className="space-y-4">
                    <p className="text-sm font-medium text-foreground">{t("keyTitle")}</p>
                    {/* the random key first; the other types only behind "more options" */}
                    <Field label={t(`keyTypes.${d.keyType || "RANDOM"}`)} htmlFor="dp-key">
                        <input id="dp-key" className={inputClass} value={d.key} maxLength={80} autoComplete="off" spellCheck={false}
                            placeholder={t(`keyPlaceholders.${d.keyType || "RANDOM"}`)} onChange={e => setD({ ...d, key: e.target.value })} />
                    </Field>
                    <p className="flex gap-2 text-xs leading-relaxed text-foreground-muted">
                        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />{t("randomTip")}
                    </p>
                    <div>
                        <button type="button" onClick={() => setMore(m => !m)} aria-expanded={more} aria-controls="dp-types"
                            className="flex items-center gap-1 text-sm font-medium text-link hover:underline cursor-pointer">
                            <ChevronRight className={`h-4 w-4 transition-transform ${more ? "rotate-90" : ""}`} aria-hidden="true" />{t("moreOptions")}
                        </button>
                        {more && (
                            <div id="dp-types" role="radiogroup" aria-label={t("keyType")} className="mt-2 flex flex-wrap gap-2">
                                {KEY_TYPES.map(k => (
                                    <label key={k} className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors ${d.keyType === k ? "border-primary bg-primary/10 text-foreground" : "border-border text-foreground-muted hover:bg-surface-hover"}`}>
                                        <input type="radio" name="dp-type" value={k} className="accent-primary" checked={d.keyType === k}
                                            onChange={() => setD({ ...d, keyType: k, key: "" })} />
                                        {t(`keyTypes.${k}`)}{k === "RANDOM" && <span className="text-xs text-emerald-700 dark:text-emerald-400">{t("recommended")}</span>}
                                    </label>
                                ))}
                            </div>
                        )}
                    </div>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <Field label={t("name")} htmlFor="dp-name" hint={t("nameHint")}>
                            <input id="dp-name" className={inputClass} value={d.name} maxLength={60} onChange={e => setD({ ...d, name: e.target.value })} />
                        </Field>
                        <Field label={t("city")} htmlFor="dp-city" hint={t("cityHint")}>
                            <input id="dp-city" className={inputClass} value={d.city} maxLength={40} onChange={e => setD({ ...d, city: e.target.value })} />
                        </Field>
                    </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <fieldset className="space-y-2">
                        <legend className="mb-2 text-sm font-medium text-foreground">{t("amountTitle")}</legend>
                        <div className="flex items-center gap-2">
                            <select aria-label={t("kind")} className={`${inputClass} min-w-0 flex-1`} value={d.kind} onChange={e => setD({ ...d, kind: e.target.value as DepositSettings["kind"] })}>
                                <option value="PERCENT">{t("kindPercent")}</option>
                                <option value="FIXED">{t("kindFixed")}</option>
                            </select>
                            {d.kind === "PERCENT" ? (
                                <div className="relative w-24 shrink-0">
                                    <input type="number" min={1} max={100} aria-label={t("kindPercent")} className={`${inputClass} ${noSpin} pr-8`} value={d.percent || ""}
                                        onChange={e => setD({ ...d, percent: Number(e.target.value) })} />
                                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-foreground-muted">%</span>
                                </div>
                            ) : (
                                <div className="relative w-32 shrink-0">
                                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-foreground-muted">R$</span>
                                    <input type="number" min={1} step="0.01" aria-label={t("kindFixed")} className={`${inputClass} ${noSpin} pl-10`} value={d.amount || ""}
                                        onChange={e => setD({ ...d, amount: Number(e.target.value) })} />
                                </div>
                            )}
                        </div>
                        <p className="text-xs text-foreground-muted">{t("partOfPrice")} {t("example", { price: money(EXAMPLE_PRICE), deposit: money(example), rest: money(EXAMPLE_PRICE - example) })}</p>
                    </fieldset>
                    <Field label={t("deadline")} htmlFor="dp-min" hint={t("deadlineHint")}>
                        <select id="dp-min" className={inputClass} value={d.minutes} onChange={e => setD({ ...d, minutes: Number(e.target.value) })}>
                            {(MINUTES.includes(d.minutes) ? MINUTES : [d.minutes, ...MINUTES]).map(m => <option key={m} value={m}>{timeLabel(m)}</option>)}
                        </select>
                    </Field>
                </div>
            </div>
        </Card>
    )
}
