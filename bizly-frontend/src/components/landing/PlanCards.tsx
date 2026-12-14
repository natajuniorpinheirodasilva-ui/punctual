"use client"

import Link from "next/link"
import { useId } from "react"
import { Check } from "lucide-react"
import { useFormatter, useTranslations } from "next-intl"
import TeamSeats from "@/components/ui/TeamSeats"
import type { Plan } from "@/lib/serverApi"
import { setCalcStaff, useCalcPrice, useCalcStaff } from "./priceStore"
import { useRecommendedPlan } from "./PlanPayback"

const FREE_FEATURES = ["staff", "bookings", "basics", "page"]
const CARDS: { id: Plan["id"]; seats: number; features: string[] }[] = [
    { id: "SOLO", seats: 1, features: ["staff", "bookings", "reminders", "money", "loyalty", "winback"] },
    { id: "TEAM", seats: 5, features: ["staff", "bookings", "commissions", "pdf"] },
    { id: "BUSINESS", seats: 15, features: ["staff", "bookings", "pdf"] },
]
const MAX_STAFF = 15

// The visitor drags the team size: seats fill up in every card, and the plan that fits turns pen blue and steps forward.
export default function PlanCards({ plans }: { plans: Plan[] }) {
    const t = useTranslations("landing")
    const format = useFormatter()
    const sliderId = useId()
    const staff = useCalcStaff()
    const visitPrice = useCalcPrice()
    const recommended = useRecommendedPlan().id
    const money = (value: number, currency: string) => format.number(value, { style: "currency", currency })

    return (
        <>
            <div className="mt-10 max-w-xl text-white">
                <div className="flex items-end justify-between gap-6">
                    <label htmlFor={sliderId} className="pb-1 text-lg font-semibold">{t("plans.sizeQuestion")}</label>
                    <span className="font-display text-6xl font-extrabold leading-none tabular-nums" aria-hidden="true">{staff}</span>
                </div>
                <input id={sliderId} type="range" min={1} max={MAX_STAFF} step={1} value={staff}
                    onChange={e => setCalcStaff(Number(e.target.value))}
                    className="mt-4 h-6 w-full cursor-pointer accent-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white" />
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
                    <p className="mt-4 text-sm text-foreground-muted xl:min-h-10">{t("plans.cards.FREE.detail")}</p>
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
                    const tooSmall = staff > card.seats
                    const muted = on ? "text-white/85" : "text-foreground-muted"
                    return (
                        <li key={card.id} className={`flex flex-col rounded-sm border p-6 transition-[background-color,border-color,translate,box-shadow] duration-300 motion-reduce:transition-none ${on
                            ? "border-white/30 bg-[#1c3faa] text-white shadow-[0_32px_56px_-24px_rgba(15,37,102,0.75)] xl:-translate-y-4"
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
                                        {tooSmall
                                            ? t("plans.tooSmall", { count: staff })
                                            : staff === 1
                                                ? t("plans.perDay", { price: money(price.base / 30, price.currency) })
                                                : t("plans.perPerson", { price: money(price.base / staff, price.currency), count: staff })}
                                    </p>
                                </>
                            ) : <p className={`mt-6 ${muted}`}>{t("plans.priceUnavailable")}</p>}

                            {/* room for three rows of seats in every card, so the buttons line up */}
                            <div className="mt-5 xl:min-h-[6.25rem]">
                                <TeamSeats seats={card.seats} taken={Math.min(staff, card.seats)} inverted={on} />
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
