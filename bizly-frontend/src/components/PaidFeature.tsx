'use client'

import Link from "next/link"
import { Lock } from "lucide-react"
import { useTranslations } from "next-intl"

export type PaidFeatureName = "reminders" | "finance" | "clientPlans" | "loyalty" | "tabs"

// The API answered 403 plan.feature_unavailable: say what the feature does and where to get it.
export default function PaidFeature({ feature, compact = false }: { feature: PaidFeatureName; compact?: boolean }) {
    const t = useTranslations("paidFeature")
    return (
        <section className={`rounded-2xl border border-border bg-surface shadow-sm ${compact ? "p-5" : "px-6 py-10 text-center"}`}>
            <div className={compact ? "flex gap-3" : "mx-auto max-w-md"}>
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-link ${compact ? "" : "mx-auto mb-4"}`}>
                    <Lock className="h-4 w-4" />
                </span>
                <div>
                    <h2 className="font-display text-xl font-bold text-ink">{t(`${feature}.title`)}</h2>
                    <p className="mt-1 text-sm text-foreground-muted">{t(`${feature}.body`)}</p>
                    <Link href="/dashboard/settings?tab=plan" className="mt-3 inline-block text-sm font-semibold text-link hover:underline">
                        {t("cta")}
                    </Link>
                </div>
            </div>
        </section>
    )
}

// true when a response is the "your plan doesn't include this" refusal
export async function isPaidOnly(res: Response) {
    if (res.status !== 403) return false
    const body = await res.clone().json().catch(() => null)
    return body?.code === "plan.feature_unavailable"
}
