import Link from "next/link"
import { getFormatter, getTranslations } from "next-intl/server"
import PlanCards from "@/components/landing/PlanCards"
import { RecommendedNote } from "@/components/landing/PlanPayback"
import type { Plan } from "@/lib/serverApi"

export const planIds = ["SOLO", "TEAM", "BUSINESS"] as const

export const primaryCta = "inline-flex items-center justify-center rounded-sm bg-primary px-6 py-3.5 text-base font-semibold text-white transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
// the same call on navy or over a dark photo
export const navyCta = "inline-flex items-center justify-center rounded-sm bg-white px-7 py-4 text-lg font-semibold text-[#1c3faa] transition-colors hover:bg-[#e8edf9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"

// The free and paid plans as cards. Shared by the landing, the trade pages and /precos, which is the
// full page: there the heading is the page's h1 and the comparison table comes next, so no link to it.
export default async function PlansSection({ plans, fullPage = false }: { plans: Plan[]; fullPage?: boolean }) {
    const t = await getTranslations("landing")
    const format = await getFormatter()
    const Heading = fullPage ? "h1" : "h2"
    return (
        <section id="planos" className="relative isolate scroll-mt-20 bg-background">
            {/* navy ruled band behind the title and the top of the cards; always dark, so its colors are fixed */}
            <div className={`plans-band absolute inset-x-0 top-0 -z-10 ${fullPage ? "h-[42rem]" : "h-[46rem]"}`} aria-hidden="true" />
            <div className={`mx-auto max-w-6xl px-4 sm:px-6 ${fullPage ? "py-14 lg:py-16" : "py-20 lg:py-24"}`}>
                <Heading className={`max-w-3xl text-balance font-display font-extrabold tracking-tight text-white ${fullPage ? "text-4xl sm:text-6xl" : "text-4xl sm:text-5xl"}`}>
                    {t("plans.title")}
                </Heading>
                <p className="mt-4 max-w-2xl text-lg text-[#d6deef]">{t("plans.subtitle")}</p>

                <PlanCards plans={plans} />
                <RecommendedNote />

                <div className="mt-6 grid max-w-3xl gap-2 text-sm leading-relaxed text-foreground-muted">
                    <p>{t("plans.trialNote")}</p>
                    <p>{t("plans.overage", { price: format.number(0.15, { style: "currency", currency: "BRL" }) })}</p>
                </div>
                {!fullPage && (
                    <Link href="/precos" className="mt-6 inline-block font-semibold text-link underline decoration-primary-muted underline-offset-4 hover:decoration-2">
                        {t("plans.seeAll")}
                    </Link>
                )}
            </div>
        </section>
    )
}
