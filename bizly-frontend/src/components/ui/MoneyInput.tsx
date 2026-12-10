'use client'

import type { InputHTMLAttributes } from "react"
import { useLocale } from "next-intl"

// currencySymbol: "R$" for BRL in pt-BR, "$" for USD in en...
export function currencySymbol(currency: string, locale: string) {
    try {
        return new Intl.NumberFormat(locale, { style: "currency", currency }).formatToParts(0)
            .find(p => p.type === "currency")?.value ?? currency
    } catch {
        return currency
    }
}

// A money field: the currency symbol sits inside the input, before the value ("R$ 50,00").
export default function MoneyInput({ currency, className = "", style, ...props }:
    InputHTMLAttributes<HTMLInputElement> & { currency: string }) {
    const locale = useLocale()
    const symbol = currencySymbol(currency, locale)
    return (
        <div className="relative">
            <span aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm text-foreground-muted">
                {symbol}
            </span>
            <input inputMode="decimal" {...props} className={className}
                style={{ ...style, paddingLeft: `calc(${symbol.length}ch + 1.5rem)` }} />
        </div>
    )
}
