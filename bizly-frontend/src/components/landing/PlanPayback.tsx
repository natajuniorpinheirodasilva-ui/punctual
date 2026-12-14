"use client"

import { useTranslations } from "next-intl"
import { useCalcPerWeek, useCalcStaff } from "./priceStore"

// Each plan's caps (see the plans table): people on the team and link bookings a month.
const PLAN_CAPS = [
    { id: "SOLO", staff: 1, bookings: 200 },
    { id: "TEAM", staff: 5, bookings: 1000 },
] as const

// The smallest plan that fits the calculator's team size and monthly volume.
export function useRecommendedPlan() {
    const staff = useCalcStaff()
    const monthly = Math.round(useCalcPerWeek() * 4.3)
    const fit = PLAN_CAPS.find(p => staff <= p.staff && monthly <= p.bookings)
    return { monthly, staff, id: fit?.id ?? "BUSINESS" }
}

// What the suggestion is based on, and that the choice is the visitor's.
export function RecommendedNote() {
    const t = useTranslations("landing")
    const { monthly, staff } = useRecommendedPlan()
    return <p className="mt-6 max-w-3xl text-sm leading-relaxed text-foreground-muted">{t("recommended.note", { monthly, staff })}</p>
}
