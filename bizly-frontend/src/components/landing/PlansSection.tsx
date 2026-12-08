import Link from "next/link"
import { getFormatter, getTranslations } from "next-intl/server"
import { PaybackCount, PaybackLabel, RecommendedBadge, RecommendedNote } from "@/components/landing/PlanPayback"
import type { Plan } from "@/lib/serverApi"

export const planIds = ["SOLO", "TEAM", "BUSINESS"] as const
// rows of the plan comparison; each plan's value is a translation key under landing.plans.values
const planRows = ["staff", "bookings", "basics", "reminders", "winback", "loyalty", "money", "commissions", "pdf"] as const
// the table also shows the free plan (not sold, so it isn't in the catalog)
const columnIds = ["FREE", ...planIds] as const

export const primaryCta = "inline-flex items-center justify-center rounded-sm bg-primary px-6 py-3.5 text-base font-semibold text-white transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"

// A comparison table on wide screens, one block per plan on phones. Shared by the landing, the trade pages and /precos.
export default async function PlansSection({ plans }: { plans: Plan[] }) {
    const t = await getTranslations("landing")
    const format = await getFormatter()
    const priceOf = (id: string) => {
        if (id === "FREE") return format.number(0, { style: "currency", currency: plans[0]?.price?.currency ?? "BRL", maximumFractionDigits: 0 })
        const p = plans.find(plan => plan.id === id)?.price
        return p ? format.number(p.base, { style: "currency", currency: p.currency }) : null
    }
    return (
        <section id="planos" className="scroll-mt-20 border-t border-border bg-surface">
            <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-24">
                <h2 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">{t("plans.title")}</h2>
                <p className="mt-4 max-w-2xl text-lg text-foreground-muted">{t("plans.subtitle")}</p>

                <table className="mt-12 hidden w-full table-fixed border-collapse text-left md:table">
                    <caption className="sr-only">{t("plans.title")}</caption>
                    <thead>
                        <tr className="border-b-2 border-ink">
                            <td className="w-[22%]" />
                            {columnIds.map(id => (
                                <th key={id} scope="col" className="px-4 pb-4 align-bottom">
                                    <span className="block font-display text-xl font-bold text-ink">{t(`plans.names.${id}`)}</span>
                                    <RecommendedBadge id={id} />
                                    <span className="mt-1 block text-foreground">
                                        {priceOf(id)
                                            ? <><span className="font-display text-3xl font-extrabold">{priceOf(id)}</span> <span className="text-sm text-foreground-muted">{t("plans.perMonth")}</span></>
                                            : <span className="text-sm text-foreground-muted">{t("plans.priceUnavailable")}</span>}
                                    </span>
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {planRows.map(row => (
                            <tr key={row} className="border-b border-border transition-colors hover:bg-background">
                                <th scope="row" className="py-4 pr-4 font-medium text-foreground-muted">{t(`plans.rows.${row}`)}</th>
                                {columnIds.map(id => (
                                    <td key={id} className="px-4 py-4 text-foreground">{t(`plans.values.${id}.${row}`)}</td>
                                ))}
                            </tr>
                        ))}
                        <tr className="border-b border-border">
                            <th scope="row" className="py-4 pr-4 font-medium text-foreground-muted"><PaybackLabel /></th>
                            {columnIds.map(id => (
                                <td key={id} className="px-4 py-4"><PaybackCount planPrice={plans.find(p => p.id === id)?.price?.base ?? null} /></td>
                            ))}
                        </tr>
                    </tbody>
                </table>

                <div className="hidden md:block"><RecommendedNote /></div>

                <div className="mt-10 grid gap-8 md:hidden">
                    {columnIds.map(id => (
                        <div key={id} className="border-t-2 border-ink pt-4">
                            <div className="flex items-baseline justify-between gap-3">
                                <div>
                                    <h3 className="font-display text-xl font-bold text-ink">{t(`plans.names.${id}`)}</h3>
                                    <RecommendedBadge id={id} />
                                </div>
                                <p className="text-foreground">
                                    {priceOf(id)
                                        ? <><span className="font-display text-2xl font-extrabold">{priceOf(id)}</span> <span className="text-sm text-foreground-muted">{t("plans.perMonth")}</span></>
                                        : <span className="text-sm text-foreground-muted">{t("plans.priceUnavailable")}</span>}
                                </p>
                            </div>
                            <dl className="mt-3 divide-y divide-border">
                                {planRows.map(row => (
                                    <div key={row} className="flex justify-between gap-4 py-2.5 text-sm">
                                        <dt className="text-foreground-muted">{t(`plans.rows.${row}`)}</dt>
                                        <dd className="text-right text-foreground">{t(`plans.values.${id}.${row}`)}</dd>
                                    </div>
                                ))}
                                <div className="flex justify-between gap-4 py-2.5 text-sm">
                                    <dt className="text-foreground-muted"><PaybackLabel /></dt>
                                    <dd className="text-right"><PaybackCount planPrice={plans.find(p => p.id === id)?.price?.base ?? null} /></dd>
                                </div>
                            </dl>
                        </div>
                    ))}
                </div>
                <div className="md:hidden"><RecommendedNote /></div>

                <p className="mt-6 max-w-3xl text-sm leading-relaxed text-foreground-muted">
                    {t("plans.overage", { price: format.number(0.15, { style: "currency", currency: "BRL" }) })}
                </p>
                <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
                    <Link href="/register" className={primaryCta}>{t("cta")}</Link>
                    <p className="text-sm text-foreground-muted">{t("plans.trialNote")}</p>
                </div>
            </div>
        </section>
    )
}
