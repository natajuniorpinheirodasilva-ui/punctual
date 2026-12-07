"use client"

import { useFormatter, useTranslations } from "next-intl"
import { useCalcPrice } from "./priceStore"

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
