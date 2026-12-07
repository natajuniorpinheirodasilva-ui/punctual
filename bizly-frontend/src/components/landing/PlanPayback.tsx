"use client"

import { useFormatter, useTranslations } from "next-intl"
import { useCalcPerWeek, useCalcPrice, useCalcStaff } from "./priceStore"

// Same number as the calculator: no-shows a month that pay for this plan at the price picked there.
export function PaybackCount({ planPrice }: { planPrice: number | null }) {
    const t = useTranslations("landing")
    const price = useCalcPrice()
    if (!planPrice) return <>—</>
    return (
        <span className="rounded bg-highlight px-1.5 py-0.5 font-semibold text-highlight-foreground">
            {t("plansPayback", { count: Math.max(1, Math.ceil(planPrice / price)) })}
        </span>
    )
}

// Row label with the calculator's price, so the counts read as "at your price".
export function PaybackLabel() {
    const t = useTranslations("landing")
    const format = useFormatter()
    const price = useCalcPrice()
    return (
        <>
            {t("plansPaybackRow")}
            <span className="block text-sm font-normal">
                {t("plansPaybackPrice", { price: format.number(price, { style: "currency", currency: "BRL", maximumFractionDigits: 0 }) })}
            </span>
        </>
    )
}

// Each plan's caps (see the plans table): people on the team and link bookings a month.
const PLAN_CAPS = [
    { id: "SOLO", staff: 1, bookings: 200 },
    { id: "TEAM", staff: 5, bookings: 1000 },
] as const

// The smallest plan that fits the calculator's team size and monthly volume.
function useRecommendedPlan() {
    const staff = useCalcStaff()
    const monthly = Math.round(useCalcPerWeek() * 4.3)
    const fit = PLAN_CAPS.find(p => staff <= p.staff && monthly <= p.bookings)
    return { monthly, staff, id: fit?.id ?? "BUSINESS" }
}

// Badge under the plan name when it fits the calculator's volume.
export function RecommendedBadge({ id }: { id: string }) {
    const t = useTranslations("landing")
    if (useRecommendedPlan().id !== id) return null
    return (
        <span className="mt-1.5 inline-block rounded-full bg-primary px-2.5 py-0.5 text-xs font-semibold text-white">
            {t("recommended.badge")}
        </span>
    )
}

// What the suggestion is based on, and that the choice is the visitor's.
export function RecommendedNote() {
    const t = useTranslations("landing")
    const { monthly, staff } = useRecommendedPlan()
    return <p className="mt-6 max-w-3xl text-sm leading-relaxed text-foreground-muted">{t("recommended.note", { monthly, staff })}</p>
}
