"use client"

import { useId, useState } from "react"
import { useFormatter, useTranslations } from "next-intl"
import { setCalcPerWeek, setCalcPrice, setCalcStaff, useCalcPerWeek, useCalcPrice, useCalcStaff } from "./priceStore"

const WEEKS_PER_MONTH = 4.3

type Props = {
    // plan names and BRL prices; empty when the API did not answer
    plans: { name: string; price: number }[]
}

// What no-shows cost per month, from the visitor's own numbers, laid out like a ledger sheet.
export default function NoShowCalculator({ plans }: Props) {
    const t = useTranslations("landing.calc")
    const format = useFormatter()
    const staff = useCalcStaff()
    const perWeek = useCalcPerWeek()
    const setPerWeek = setCalcPerWeek
    // no-shows per week as a plain count: easier to estimate than a percentage
    const [missedWeek, setMissedWeek] = useState(3)
    const price = useCalcPrice()
    const setPrice = setCalcPrice

    const money = (v: number) => format.number(v, { style: "currency", currency: "BRL", maximumFractionDigits: 0 })

    const monthly = Math.round(perWeek * WEEKS_PER_MONTH)
    // a third of the week is already an extreme no-show rate; beyond that the slider would be noise
    const maxMissed = Math.max(1, Math.ceil(perWeek / 3))
    const missed = Math.min(missedWeek, maxMissed)
    const missedMonth = Math.round(missed * WEEKS_PER_MONTH)
    const booked = monthly * price
    // rounded counts so the receipt lines add up
    const lost = missedMonth * price
    // working days lost: no-shows over the daily volume (6-day week)
    // no-shows a month that pay for each plan at the chosen price
    const payback = plans.map(p => ({ ...p, count: Math.max(1, Math.ceil(p.price / price)) }))
    const daysLost = format.number(missedMonth / (perWeek / 6), { maximumFractionDigits: 1 })

    return (
        <div>
        <div className="grid gap-10 lg:grid-cols-[1fr_1.1fr] lg:items-center lg:gap-16">
            <div className="grid gap-7">
                <Slider label={t("staff")} value={staff} min={1} max={15} step={1} onChange={setCalcStaff} display={String(staff)} />
                <Slider label={t("perWeek")} value={perWeek} min={5} max={150} step={1} onChange={setPerWeek} display={String(perWeek)} />
                <Slider label={t("noShow")} value={missed} min={0} max={maxMissed} step={1} onChange={setMissedWeek} display={t("noShowOf", { missed, total: perWeek })} />
                <Slider label={t("price")} value={price} min={10} max={300} step={5} onChange={setPrice} display={money(price)} />
                <p className="text-sm text-foreground-muted">{t("note")}</p>
            </div>

            <div className="border-l-2 border-highlight pl-6 sm:pl-10" aria-live="polite">
                <p className="text-lg font-semibold text-foreground">{t("result")}</p>
                <p className="mt-1 font-display text-7xl font-extrabold tabular-nums text-highlight sm:text-8xl">{money(lost)}</p>
                <p className="mt-2 text-lg text-foreground-muted">{t("perYear", { value: money(lost * 12) })}</p>
                {payback.length > 0 && (
                    <div className="mt-6 border-t border-border pt-5">
                        <p className="font-semibold">{t("paybackTitle")}</p>
                        <ul className="mt-2 grid grid-cols-3 gap-3">
                            {payback.map(p => (
                                <li key={p.name}>
                                    <span className="block text-sm text-foreground-muted">{p.name}</span>
                                    <span className="font-display text-3xl font-extrabold text-primary">{t("paybackCount", { count: p.count })}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
            </div>
        </div>

        <div className="mt-16 grid gap-8 lg:grid-cols-[1.2fr_1fr]">
            <Week perWeek={perWeek} missed={missed} title={t("week.title")} legendDone={t("week.came")} legendMissed={t("week.missed")} />

            {/* the month on paper vs. what actually came in: a receipt, so it reads as money */}
            <div className="border border-border bg-background p-6 font-medium text-foreground sm:p-8">
                <p className="font-display text-xl font-bold">{t("receipt.title")}</p>
                <dl className="mt-5 divide-y divide-border tabular-nums">
                    <div className="flex justify-between gap-4 py-3">
                        <dt>{t("receipt.booked", { count: monthly })}</dt>
                        <dd>{money(booked)}</dd>
                    </div>
                    <div className="flex justify-between gap-4 py-3 text-highlight">
                        <dt>{t("receipt.missed", { count: missedMonth })}</dt>
                        <dd>− {money(lost)}</dd>
                    </div>
                    <div className="flex justify-between gap-4 py-3 text-lg font-bold text-primary">
                        <dt>{t("receipt.real")}</dt>
                        <dd>{money(booked - lost)}</dd>
                    </div>
                </dl>
                <p className="mt-4 border-t-2 border-ink pt-4 leading-relaxed">
                    {t("receipt.days", { days: daysLost })}
                </p>
                <p className="mt-2 text-sm text-foreground-muted">{t("receipt.bills")}</p>
            </div>
        </div>
        </div>
    )
}

// one week of the visitor's chairs: each square is an appointment, the empty ones are no-shows spread over the week
function Week({ perWeek, missed, title, legendDone, legendMissed }: { perWeek: number; missed: number; title: string; legendDone: string; legendMissed: string }) {
    // spread the misses evenly so they don't bunch up at the start
    const isMissed = (i: number) => missed > 0 && Math.floor((i + 1) * missed / perWeek) > Math.floor(i * missed / perWeek)
    return (
        <div>
            <p className="font-display text-2xl font-bold text-ink">{title}</p>
            <ul className="mt-5 flex flex-wrap gap-1.5" aria-label={`${perWeek - missed} ${legendDone}, ${missed} ${legendMissed}`}>
                {Array.from({ length: perWeek }, (_, i) => (
                    <li key={i} className={isMissed(i)
                        ? "h-5 w-5 rounded-[2px] border-2 border-dashed border-highlight"
                        : "h-5 w-5 rounded-[2px] bg-primary"} />
                ))}
            </ul>
            <p className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-sm text-foreground-muted">
                <span className="flex items-center gap-2"><span className="h-3.5 w-3.5 rounded-[2px] bg-primary" />{legendDone}</span>
                <span className="flex items-center gap-2"><span className="h-3.5 w-3.5 rounded-sm border-2 border-dashed border-highlight" />{legendMissed}</span>
            </p>
        </div>
    )
}

function Slider(props: {
    label: string
    value: number
    min: number
    max: number
    step: number
    display: string
    onChange: (v: number) => void
}) {
    const id = useId()
    return (
        <div>
            <div className="flex items-baseline justify-between gap-4">
                <label htmlFor={id} className="font-medium text-foreground">{props.label}</label>
                <span className="font-display text-3xl font-bold tabular-nums text-primary">{props.display}</span>
            </div>
            <input
                id={id}
                type="range"
                min={props.min}
                max={props.max}
                step={props.step}
                value={props.value}
                onChange={e => props.onChange(Number(e.target.value))}
                className="mt-3 w-full cursor-pointer accent-primary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
            />
        </div>
    )
}
