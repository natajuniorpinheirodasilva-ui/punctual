import { Check, Minus } from "lucide-react"
import { getFormatter, getTranslations } from "next-intl/server"
import type { Plan } from "@/lib/serverApi"

// the free plan isn't sold, so it isn't in the catalog
const columns = ["FREE", "SOLO", "TEAM", "BUSINESS"] as const
// each cell's text is landing.plans.values.<plan>.<row>
const rows = ["staff", "bookings", "basics", "reminders", "money", "loyalty", "winback", "commissions", "pdf"] as const
// rows answered with yes or no, shown as icons, and who doesn't get them
const missingIn: Partial<Record<(typeof rows)[number], readonly (typeof columns)[number][]>> = {
    basics: [], reminders: ["FREE"], money: ["FREE"], loyalty: ["FREE"], commissions: ["FREE", "SOLO"],
}

// Everything side by side, four plans even on phones (small text, icons instead of words).
export default async function PlanComparison({ plans }: { plans: Plan[] }) {
    const t = await getTranslations("landing")
    const format = await getFormatter()
    const priceOf = (id: (typeof columns)[number]) => {
        if (id === "FREE") return format.number(0, { style: "currency", currency: "BRL", maximumFractionDigits: 0 })
        const p = plans.find(plan => plan.id === id)?.price
        return p && format.number(p.base, { style: "currency", currency: p.currency })
    }
    return (
        <section className="border-t border-border">
            <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-20">
                <h2 id="plan-comparison" className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">{t("plans.compareTitle")}</h2>
                <table aria-labelledby="plan-comparison" className="mt-8 w-full table-fixed border-collapse text-xs sm:text-base">
                    <thead>
                        <tr className="border-b-2 border-ink">
                            <td className="w-[30%]" />
                            {columns.map(id => (
                                <th key={id} scope="col" className="px-1 pb-3 text-center align-bottom sm:px-4">
                                    <span className="block font-display text-sm font-bold text-ink sm:text-xl">{t(`plans.names.${id}`)}</span>
                                    <span className="block font-normal text-foreground-muted">{priceOf(id)}</span>
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map(row => (
                            <tr key={row} className="border-b border-border">
                                <th scope="row" className="py-4 pr-2 text-left font-medium text-foreground">{t(`plans.rows.${row}`)}</th>
                                {columns.map(id => {
                                    const value = t(`plans.values.${id}.${row}`)
                                    const missing = missingIn[row]
                                    const Icon = missing?.includes(id) ? Minus : Check
                                    return (
                                        <td key={id} className="px-1 py-4 text-center text-foreground sm:px-4">
                                            {missing
                                                ? <><Icon className={`mx-auto h-5 w-5 ${Icon === Check ? "text-link" : "text-foreground-subtle"}`} aria-hidden="true" /><span className="sr-only">{value}</span></>
                                                : value}
                                        </td>
                                    )
                                })}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </section>
    )
}
