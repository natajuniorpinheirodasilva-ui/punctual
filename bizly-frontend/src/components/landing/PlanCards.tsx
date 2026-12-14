"use client"

import Link from "next/link"
import { useId } from "react"
import { Check } from "lucide-react"
import { useFormatter, useTranslations } from "next-intl"
import TeamSeats from "@/components/ui/TeamSeats"
import type { Plan } from "@/lib/serverApi"
import { fitsBookings, fitsStaff, planLimits } from "@/lib/plans"
import { setCalcPerWeek, setCalcStaff, useCalcPerWeek, useCalcPrice, useRecommendedPlan } from "./priceStore"

const FREE_FEATURES = ["staff", "bookings", "basics", "page"]
const CARDS: { id: Plan["id"]; features: string[] }[] = [
    { id: "SOLO", features: ["staff", "bookings", "reminders", "winback", "money", "loyalty", "tabs", "noBranding"] },
    { id: "TEAM", features: ["staff", "bookings", "commissions", "pdf"] },
    { id: "BUSINESS", features: ["staff", "bookings", "pdf"] },
]

// The visitor drags the team size: seats fill up in every card, and the plan that fits turns pen blue and steps forward.
// askVolume: also ask how many appointments a week, on pages without the no-show calculator (it already asks).
export default function PlanCards({ plans, askVolume }: { plans: Plan[]; askVolume: boolean }) {
    const t = useTranslations("landing")
    const format = useFormatter()
    const visitPrice = useCalcPrice()
    const perWeek = useCalcPerWeek()
    const { staff, monthly, id: recommended } = useRecommendedPlan()
    const planName = t(`plans.names.${recommended}`)
    const money = (value: number, currency: string) => format.number(value, { style: "currency", currency })

    return (
        <>
            <div className="mt-10 max-w-xl text-white">
                <BigSlider label={t("plans.sizeQuestion")} value={staff} min={1} max={planLimits.BUSINESS.staff} onChange={setCalcStaff} />
                {askVolume && <div className="mt-7"><BigSlider label={t("plans.volumeQuestion")} value={perWeek} min={5} max={300} step={5} onChange={setCalcPerWeek} /></div>}
                {/* why that plan lights up below */}
                <p className="mt-4 min-h-[5rem] leading-relaxed text-[#d6deef] sm:min-h-[3.25rem]" aria-live="polite">
                    {staff === 1 && !fitsBookings("SOLO", monthly)
                        ? t("recommended.busyAlone", { monthly, limit: planLimits.SOLO.bookings, plan: planName })
                        : staff === 1
                            ? `${t("recommended.alone", { monthly })}${fitsBookings("FREE", monthly) ? ` ${t("recommended.freeToo")}` : ""}`
                            : t("recommended.team", { count: staff, monthly, plan: planName })}
                </p>
                <p className="mt-2 text-sm leading-relaxed text-[#b9caff]">{t("recommended.disclaimer")}</p>
            </div>

            <ul className="mt-12 grid gap-6 md:grid-cols-2 xl:grid-cols-4 xl:gap-4">
                {/* free: never the suggestion, so it gets its own accent (thick pen border and a filled button) */}
                <li className="flex flex-col rounded-sm border-2 border-primary bg-surface p-6 text-foreground">
                    <div className="flex min-h-9 items-center justify-between gap-3">
                        <h3 className="font-display text-2xl font-bold">{t("plans.names.FREE")}</h3>
                        <span className="-rotate-3 whitespace-nowrap font-hand text-2xl font-bold leading-none text-link">{t("plans.cards.FREE.note")}</span>
                    </div>
                    <p className="mt-1 text-foreground-muted xl:min-h-12">{t("plans.cards.FREE.for")}</p>
                    <p className="mt-6 flex flex-wrap items-baseline gap-x-2">
                        <span className="font-display text-4xl font-extrabold tracking-tight text-link">
                            {format.number(0, { style: "currency", currency: "BRL", maximumFractionDigits: 0 })}
                        </span>
                        <span className="text-foreground-muted">{t("plans.perMonth")}</span>
                    </p>
                    <p className="mt-4 text-sm text-foreground-muted xl:min-h-10">{!fitsStaff("FREE", staff)
                            ? t("plans.onlyOne")
                            : !fitsBookings("FREE", monthly)
                                ? t("plans.tooFewBookings", { limit: planLimits.FREE.bookings, monthly })
                                : t("plans.cards.FREE.detail")}</p>
                    <div className="mt-5 xl:min-h-[6.25rem]"><TeamSeats seats={1} taken={1} /></div>
                    <Link href="/register" className="mt-6 inline-flex items-center justify-center rounded-sm bg-primary px-4 py-3.5 text-base font-semibold text-white transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
                        {t("plans.freeCta")}
                    </Link>
                    <p className="mt-7 font-semibold">{t("plans.cards.FREE.lead")}</p>
                    <ul className="mt-3 grid gap-2.5">
                        {FREE_FEATURES.map(f => (
                            <li key={f} className="flex gap-2.5">
                                <Check className="mt-1 h-4 w-4 shrink-0 text-link" aria-hidden="true" />
                                {t(`plans.cards.FREE.${f}`)}
                            </li>
                        ))}
                    </ul>
                </li>
                {CARDS.map(card => {
                    const price = plans.find(p => p.id === card.id)?.price
                    const on = recommended === card.id
                    const seats = planLimits[card.id].staff
                    const muted = on ? "text-white/85" : "text-foreground-muted"
                    return (
                        <li key={card.id} className={`flex flex-col rounded-sm border p-6 transition-[background-color,border-color,translate,box-shadow] duration-300 motion-reduce:transition-none ${on
                            ? "border-white/30 bg-[#1c3faa] text-white shadow-[0_32px_56px_-24px_rgba(15,37,102,0.75)] max-md:order-first xl:-translate-y-4"
                            : "border-border-strong bg-surface text-foreground"}`}>
                            <div className="flex min-h-9 items-center justify-between gap-3">
                                <h3 className="font-display text-2xl font-bold">{t(`plans.names.${card.id}`)}</h3>
                                {on && <span className="-rotate-3 whitespace-nowrap font-hand text-2xl font-bold leading-none">{t("plans.yours")}</span>}
                            </div>
                            <p className={`mt-1 xl:min-h-12 ${muted}`}>{t(`plans.cards.${card.id}.for`)}</p>

                            {price ? (
                                <>
                                    <p className="mt-6 flex flex-wrap items-baseline gap-x-2">
                                        <span className="relative font-display text-4xl font-extrabold tracking-tight tabular-nums">
                                            {money(price.base, price.currency)}
                                            {on && (
                                                <svg viewBox="0 0 200 12" preserveAspectRatio="none" className="absolute -bottom-2 left-0 h-2.5 w-full" aria-hidden="true">
                                                    <path d="M2 8 C 45 2, 85 11, 125 5 S 180 4, 198 7" pathLength={1} strokeDasharray={1} fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" vectorEffect="non-scaling-stroke"
                                                        className="motion-safe:animate-[pen-line_0.5s_ease-out]" />
                                                </svg>
                                            )}
                                        </span>
                                        <span className={muted}>{t("plans.perMonth")}</span>
                                    </p>
                                    <p className={`mt-4 text-sm xl:min-h-10 ${muted}`}>
                                        {!fitsStaff(card.id, staff)
                                            ? t("plans.tooSmall", { count: staff })
                                            : !fitsBookings(card.id, monthly)
                                                ? t("plans.tooFewBookings", { limit: planLimits[card.id].bookings ?? 0, monthly })
                                            : !on
                                                ? t("plans.roomFor", { count: seats })
                                                : staff === 1
                                                    ? t("plans.perDay", { price: money(price.base / 30, price.currency) })
                                                    : t("plans.perPerson", { price: money(price.base / staff, price.currency), count: staff })}
                                    </p>
                                </>
                            ) : <p className={`mt-6 ${muted}`}>{t("plans.priceUnavailable")}</p>}

                            {/* room for three rows of seats in every card, so the buttons line up */}
                            <div className="mt-5 xl:min-h-[6.25rem]">
                                <TeamSeats seats={seats} taken={Math.min(staff, seats)} inverted={on} />
                            </div>

                            <Link href="/register" className={`mt-6 inline-flex items-center justify-center rounded-sm px-4 py-3.5 text-base font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 ${on
                                ? "bg-white text-[#1c3faa] hover:bg-[#e8edf9] focus-visible:outline-white"
                                : "border border-border-strong text-foreground hover:border-primary hover:text-link focus-visible:outline-primary"}`}>
                                {t("cta")}
                            </Link>

                            <p className="mt-7 font-semibold">{t(`plans.cards.${card.id}.lead`)}</p>
                            <ul className="mt-3 grid gap-2.5">
                                {card.features.map(f => (
                                    <li key={f} className="flex gap-2.5">
                                        <Check className={`mt-1 h-4 w-4 shrink-0 ${on ? "text-white" : "text-link"}`} aria-hidden="true" />
                                        {t(`plans.cards.${card.id}.${f}`)}
                                    </li>
                                ))}
                            </ul>

                            {price && (
                                <p className={`mt-auto pt-7 text-sm ${muted}`}>
                                    {t("plans.cardPayback", {
                                        count: Math.max(1, Math.ceil(price.base / visitPrice)),
                                        price: format.number(visitPrice, { style: "currency", currency: price.currency, maximumFractionDigits: 0 }),
                                    })}
                                </p>
                            )}
                        </li>
                    )
                })}
            </ul>
        </>
    )
}

// a question with its answer in big numbers, on navy
function BigSlider({ label, value, min, max, step = 1, onChange }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void }) {
    const id = useId()
    return (
        <div>
            <div className="flex items-end justify-between gap-6">
                <label htmlFor={id} className="pb-1 text-lg font-semibold">{label}</label>
                <span className="font-display text-6xl font-extrabold leading-none tabular-nums" aria-hidden="true">{value}</span>
            </div>
            <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(Number(e.target.value))}
                className="mt-3 h-8 w-full cursor-pointer accent-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white" />
        </div>
    )
}
