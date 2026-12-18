"use client"

import { Fragment } from "react"
import Link from "next/link"
import { Check, Minus } from "lucide-react"
import { useFormatter, useTranslations } from "next-intl"
import type { Plan } from "@/lib/serverApi"
import { useRecommendedPlan } from "./priceStore"

// the free plan isn't sold, so it isn't in the catalog
const columns = ["FREE", "SOLO", "DUO", "TEAM", "TEAM_PLUS", "BUSINESS"] as const
type Column = (typeof columns)[number]

// What the API enforces: plans.features (migrations), bookingquota.go and exportlimits.go. Keep in sync.
// from: the first plan that has it; "text": the cell shows landing.plans.values.<plan>.<row> instead of an icon.
const groups: { id: string; rows: { id: string; from: Column | "text" }[] }[] = [
    { id: "size", rows: [{ id: "staff", from: "text" }, { id: "bookings", from: "text" }] },
    { id: "booking", rows: [{ id: "basics", from: "FREE" }, { id: "page", from: "FREE" }, { id: "reschedule", from: "FREE" }, { id: "series", from: "FREE" }, { id: "noBranding", from: "SOLO" }, { id: "deposit", from: "SOLO" }, { id: "slug", from: "TEAM" }] },
    { id: "return", rows: [{ id: "reminders", from: "SOLO" }, { id: "winback", from: "SOLO" }, { id: "loyalty", from: "SOLO" }, { id: "clientPlans", from: "TEAM" }] },
    { id: "money", rows: [{ id: "finance", from: "SOLO" }, { id: "tabs", from: "TEAM" }, { id: "commissions", from: "DUO" }, { id: "commissionRules", from: "BUSINESS" }, { id: "pdf", from: "text" }] },
]

// Everything side by side, with the same plan highlighted as in the cards above. On phones each feature's name takes
// its own line over the six answers; the roles keep it a table for screen readers despite the changed display.
export default function PlanComparison({ plans }: { plans: Plan[] }) {
    const t = useTranslations("landing")
    const format = useFormatter()
    const recommended = useRecommendedPlan().id
    const priceOf = (id: Column) => {
        if (id === "FREE") return format.number(0, { style: "currency", currency: "BRL", maximumFractionDigits: 0 })
        const p = plans.find(plan => plan.id === id)?.price
        return p && format.number(p.base, { style: "currency", currency: p.currency })
    }
    const row = "max-sm:grid max-sm:grid-cols-6 border-b border-border"
    const cell = (id: Column) => `px-1 text-center sm:px-2 lg:px-3 ${id === recommended ? "bg-primary-light" : ""}`

    return (
        <section className="border-t border-border">
            <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-20">
                <h2 id="plan-comparison" className="font-display text-4xl font-extrabold tracking-tight text-ink sm:text-5xl">{t("plans.compareTitle")}</h2>
                <table role="table" aria-labelledby="plan-comparison" className="mt-10 w-full border-collapse max-sm:block sm:table-fixed">
                    {/* stays under the site header while the rows scroll */}
                    <thead role="rowgroup" className="sticky top-16 z-10 bg-background max-sm:block">
                        <tr role="row" className="max-sm:grid max-sm:grid-cols-6">
                            <td className="w-[24%] border-b-2 border-ink max-sm:hidden" />
                            {columns.map(id => (
                                <th key={id} role="columnheader" scope="col" className={`border-b-2 px-0.5 py-3 text-center align-bottom transition-colors duration-300 max-sm:flex max-sm:flex-col max-sm:justify-end sm:px-2 sm:py-4 ${id === recommended ? "border-[#1c3faa] bg-[#1c3faa] text-white" : "border-ink text-ink"}`}>
                                    <span className="block font-display text-sm font-bold leading-tight sm:text-lg lg:text-2xl">{t(`plans.names.${id}`)}</span>
                                    <span className={`block text-[10px] font-normal tracking-tighter tabular-nums sm:text-sm sm:tracking-normal lg:text-base ${id === recommended ? "text-white/90" : "text-foreground-muted"}`}>{priceOf(id)}</span>
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody role="rowgroup" className="max-sm:block">
                        {groups.map(group => (
                            <Fragment key={group.id}>
                                <tr role="row" className="max-sm:block">
                                    <th role="rowheader" scope="colgroup" colSpan={7} className="pb-2 pt-9 text-left font-display text-xl font-bold text-ink max-sm:block">{t(`plans.groups.${group.id}`)}</th>
                                </tr>
                                {group.rows.map(({ id: rowId, from }) => (
                                    <tr key={rowId} role="row" className={row}>
                                        <th role="rowheader" scope="row" className="pr-4 text-left font-medium text-foreground max-sm:col-span-6 max-sm:pt-3 sm:py-4">{t(`plans.rows.${rowId}`)}</th>
                                        {columns.map(id => {
                                            const has = from === "text" || columns.indexOf(id) >= columns.indexOf(from)
                                            return (
                                                <td key={id} role="cell" className={`${cell(id)} py-3 text-sm transition-colors duration-300 sm:py-4 sm:text-base`}>
                                                    {from === "text" ? <span className="font-semibold text-ink">{t(`plans.values.${id}.${rowId}`)}</span> : (
                                                        <>
                                                            {has ? <Check className="mx-auto h-5 w-5 text-link" strokeWidth={3} aria-hidden="true" /> : <Minus className="mx-auto h-5 w-5 text-foreground-subtle/60" aria-hidden="true" />}
                                                            <span className="sr-only">{t(has ? "plans.included" : "plans.notIncluded")}</span>
                                                        </>
                                                    )}
                                                </td>
                                            )
                                        })}
                                    </tr>
                                ))}
                            </Fragment>
                        ))}
                        <tr role="row" className="max-sm:hidden">
                            <td />
                            {columns.map(id => (
                                <td key={id} role="cell" className={`${cell(id)} py-6`}>
                                    <Link href={id === "FREE" ? "/register" : `/register?plan=${id}`} className={`inline-flex w-full items-center justify-center rounded-sm px-3 py-3 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${id === recommended ? "bg-primary text-white hover:bg-primary-hover" : "border border-border-strong text-foreground hover:border-primary hover:text-link"}`}>
                                        {t(id === "FREE" ? "plans.freeShort" : "plans.subscribeShort")}
                                    </Link>
                                </td>
                            ))}
                        </tr>
                    </tbody>
                </table>
            </div>
        </section>
    )
}
