import Link from "next/link"
import Image from "next/image"
import { Check, X } from "lucide-react"
import { getFormatter, getTranslations } from "next-intl/server"
import SiteHeader from "@/components/landing/SiteHeader"
import NoShowCalculator from "@/components/landing/NoShowCalculator"
import { PaybackCount, PaybackLabel, RecommendedBadge, RecommendedNote } from "@/components/landing/PlanPayback"
import Footer from "@/components/Footer"

type Plan = {
    id: "SOLO" | "TEAM" | "BUSINESS"
    price: { currency: string; base: number } | null
}

// Prices come from the API (plan_prices). Only BRL for now; if the API is down the table shows no price.
// The timeout keeps the landing fast when a free-tier API is still waking up.
async function getPlans(): Promise<Plan[]> {
    const api = process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8080"
    try {
        const res = await fetch(`${api}/api/v1/plans?currency=BRL`, {
            next: { revalidate: 3600 },
            signal: AbortSignal.timeout(8000),
        })
        if (!res.ok) return []
        return await res.json()
    } catch {
        return []
    }
}

// photos: public/landing (credits in public/landing/CREDITS.md)
const tiles = [
    { id: "barbershop", src: "/landing/tile-barbershop.jpg" },
    { id: "salon", src: "/landing/tile-salon.jpg" },
    { id: "nails", src: "/landing/tile-nails.jpg" },
] as const

const planIds = ["SOLO", "TEAM", "BUSINESS"] as const
const compareRows = ["night", "forget", "move", "money"] as const
// the booking flow in order, then the reminder the day before (no screenshot: drawn as a chat)
const clientSteps = [
    { id: "pick", src: "/landing/cliente-passo-1.png" },
    { id: "who", src: "/landing/cliente-passo-2.png" },
    { id: "time", src: "/landing/cliente-passo-3.png" },
    { id: "details", src: "/landing/cliente-passo-4.png" },
    { id: "done", src: "/landing/cliente-passo-5.png" },
    { id: "remind", src: null },
] as const
const dayItems = ["today", "team", "cash"] as const
const trustItems = ["support", "card", "data", "beta"] as const
const faqs = ["card", "trialEnd", "app", "fit", "staff", "quota", "data"] as const
// rows of the plan comparison; each plan's value is a translation key under landing.plans.values
const planRows = ["staff", "bookings", "commissions", "pdf", "basics"] as const

const primaryCta = "inline-flex items-center justify-center rounded-xl bg-primary px-6 py-3.5 text-base font-semibold text-white shadow-[0_10px_24px_-12px_color-mix(in_oklab,var(--primary)_70%,transparent)] transition hover:bg-primary-hover hover:shadow-[0_16px_32px_-14px_color-mix(in_oklab,var(--primary)_80%,transparent)] motion-safe:hover:-translate-y-0.5 active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"

export default async function Home() {
    const t = await getTranslations("landing")
    const format = await getFormatter()
    const plans = await getPlans()

    const priceOf = (id: string) => {
        const p = plans.find(plan => plan.id === id)?.price
        return p ? format.number(p.base, { style: "currency", currency: p.currency }) : null
    }

    const calcPlans = planIds.flatMap(id => {
        const p = plans.find(plan => plan.id === id)?.price
        return p ? [{ name: t(`plans.names.${id}`), price: p.base }] : []
    })

    return (
        <div className="flex min-h-screen flex-col bg-background text-foreground">
            <SiteHeader />

            <main className="flex-1">
                {/* hero: a real barbershop, and the booking that just arrived from the link */}
                <section className="mx-auto grid max-w-6xl gap-12 px-4 pt-12 pb-20 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-16 lg:pt-16 lg:pb-24">
                    <div>
                        <h1 className="font-display text-[2.6rem] font-extrabold leading-[1.05] tracking-tight text-ink sm:text-6xl lg:text-[3.5rem] xl:text-[4rem]">
                            {t("hero.title")}
                        </h1>
                        <p className="mt-6 max-w-[34rem] text-lg leading-relaxed text-foreground-muted">
                            {t("hero.subtitle")}
                        </p>
                        <div className="mt-8">
                            <Link href="/register" className={primaryCta}>{t("cta")}</Link>
                        </div>
                        <ul className="mt-7 grid max-w-lg gap-x-6 gap-y-2.5 text-sm text-foreground sm:grid-cols-2">
                            {(t.raw("trust") as string[]).map(item => (
                                <li key={item} className="flex items-center gap-2">
                                    <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                                    {item}
                                </li>
                            ))}
                        </ul>
                    </div>

                    <div className="relative mx-auto w-full max-w-md lg:max-w-none">
                        <Image
                            src="/landing/hero-barber.jpg"
                            alt={t("heroPhotoAlt")}
                            width={1100}
                            height={1375}
                            priority
                            sizes="(min-width: 1024px) 480px, (min-width: 640px) 448px, 100vw"
                            className="aspect-4/5 w-full rounded-4xl object-cover"
                        />
                        <div className="absolute -top-5 right-3 w-72 sm:-right-6">
                            <ReminderBubble from={t("client.chat.business")} text={t("client.chat.text")} />
                        </div>
                        {/* the booking that came in through the link: the highlighter marks it, as in the schedule */}
                        <div className="absolute -bottom-6 left-4 right-4 rounded-2xl border border-border bg-surface p-4 shadow-[0_24px_48px_-24px_rgba(42,31,27,0.55)] sm:-left-8 sm:right-auto sm:w-80">
                            <div className="flex items-center gap-3">
                                <span className="rounded-md bg-highlight px-2.5 py-1.5 font-display text-lg font-bold tabular-nums text-highlight-foreground">
                                    {t("heroCard.time")}
                                </span>
                                <div className="min-w-0">
                                    <p className="font-semibold text-foreground">{t("heroCard.title")}</p>
                                    <p className="text-sm text-foreground-muted">{t("heroCard.text")}</p>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                {/* the loud part: what no-shows cost, on fixed petrol so it reads the same in both themes */}
                <section className="bg-[#0e6e73] text-[#faf9f7]">
                    <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-24">
                        <h2 className="max-w-2xl font-display text-3xl font-bold tracking-tight sm:text-5xl">{t("calc.title")}</h2>
                        <p className="mt-3 text-lg text-[#cfe3e3]">{t("calc.subtitle")}</p>
                        <div className="mt-12">
                            <NoShowCalculator plans={calcPlans} />
                        </div>
                    </div>
                </section>

                {/* before and after, row by row */}
                <section className="border-b border-border">
                    <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-24">
                        <h2 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">{t("compare.title")}</h2>
                        <div className="mt-10 hidden grid-cols-2 gap-8 border-b-2 border-ink pb-3 font-display text-lg font-bold md:grid">
                            <p className="text-foreground-muted">{t("compare.before")}</p>
                            <p className="text-primary">{t("compare.after")}</p>
                        </div>
                        <ul className="mt-6 divide-y divide-border md:mt-0">
                            {compareRows.map(row => (
                                <li key={row} className="grid gap-2 py-5 md:grid-cols-2 md:gap-8">
                                    <p className="flex gap-3 text-foreground-muted">
                                        <X className="mt-1 h-4 w-4 shrink-0" aria-label={t("compare.before")} />
                                        <span className="line-through decoration-foreground-subtle/60">{t(`compare.items.${row}.before`)}</span>
                                    </p>
                                    <p className="flex gap-3 font-medium text-foreground">
                                        <Check className="mt-1 h-4 w-4 shrink-0 text-primary" aria-label={t("compare.after")} />
                                        {t(`compare.items.${row}.after`)}
                                    </p>
                                </li>
                            ))}
                        </ul>
                    </div>
                </section>

                {/* the client's side: real screens of the booking page, plus the reminder message */}
                <section className="bg-surface">
                    <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-24">
                        <h2 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">{t("client.title")}</h2>
                        <p className="mt-3 max-w-2xl text-lg text-foreground-muted">{t("client.subtitle")}</p>
                        <ol className="mt-12 grid gap-x-8 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
                            {clientSteps.map((step, i) => (
                                <li key={step.id}>
                                    {step.src
                                        ? <Phone src={step.src} alt={t(`client.steps.${step.id}.alt`)} />
                                        : <ChatPhone business={t("client.chat.business")} day={t("client.chat.day")} text={t("client.chat.text")} />}
                                    <StepText n={i + 1} title={t(`client.steps.${step.id}.title`)} text={t(`client.steps.${step.id}.text`)} />
                                </li>
                            ))}
                        </ol>
                    </div>
                </section>

                {/* the owner's side */}
                <section id="recursos" className="scroll-mt-20 border-t border-border">
                    <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-24">
                        <h2 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">{t("day.title")}</h2>
                        <p className="mt-3 max-w-2xl text-lg text-foreground-muted">{t("day.subtitle")}</p>
                        <div className="relative mt-12 lg:pr-28">
                            <Image
                                src="/landing/app-agenda.png"
                                alt={t("day.agendaAlt")}
                                width={2560}
                                height={1600}
                                sizes="(min-width: 1152px) 1000px, 100vw"
                                className="w-full rounded-2xl border border-border shadow-[0_30px_60px_-30px_rgba(42,31,27,0.45)]"
                            />
                            <div className="absolute -bottom-10 right-0 hidden w-56 lg:block">
                                <Phone src="/landing/app-dia-celular.png" alt={t("day.diaAlt")} />
                            </div>
                        </div>
                        <ul className="mt-16 grid gap-8 md:grid-cols-3">
                            {dayItems.map(item => (
                                <li key={item}>
                                    <h3 className="font-display text-lg font-bold text-foreground">{t(`day.items.${item}.title`)}</h3>
                                    <p className="mt-1.5 leading-relaxed text-foreground-muted">{t(`day.items.${item}.text`)}</p>
                                </li>
                            ))}
                        </ul>
                        <Image
                            src="/landing/app-financeiro.png"
                            alt={t("day.financeiroAlt")}
                            width={2560}
                            height={1600}
                            sizes="(min-width: 1152px) 1100px, 100vw"
                            className="mt-12 w-full rounded-2xl border border-border"
                        />
                    </div>
                </section>

                {/* who it is for: three photos, then the rest of the trades; hovering one runs the highlighter */}
                <section className="border-t border-border">
                    <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-24">
                        <h2 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">{t("band.title")}</h2>
                        <ul className="mt-10 grid gap-6 sm:grid-cols-3">
                            {tiles.map(tile => (
                                <li key={tile.id}>
                                    <Image
                                        src={tile.src}
                                        alt={t(`tiles.${tile.id}.alt`)}
                                        width={800}
                                        height={1000}
                                        sizes="(min-width: 1152px) 352px, (min-width: 640px) 31vw, 100vw"
                                        className="aspect-4/5 w-full rounded-2xl object-cover"
                                    />
                                    <p className="mt-3 font-display text-xl font-bold text-ink">{t(`tiles.${tile.id}.label`)}</p>
                                </li>
                            ))}
                        </ul>
                        <h3 className="mt-14 text-base font-semibold text-foreground-muted">{t("othersTitle")}</h3>
                        <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 font-display text-2xl font-bold leading-snug text-ink sm:text-3xl">
                            {(t.raw("band.types") as string[]).slice(3).map(type => (
                                <span key={type} className="cursor-default rounded bg-[linear-gradient(var(--highlight),var(--highlight))] bg-[length:0%_70%] bg-[position:0_85%] bg-no-repeat px-1 transition-[background-size,color] duration-300 hover:bg-[length:100%_70%] hover:text-highlight-foreground">
                                    {type}
                                </span>
                            ))}
                        </p>
                    </div>
                </section>

                <section className="border-t border-border bg-surface">
                    <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-24">
                        <h2 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">{t("trustBlock.title")}</h2>
                        <ul className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
                            {trustItems.map(item => (
                                <li key={item} className="border-t-2 border-ink pt-4">
                                    <h3 className="font-display text-lg font-bold text-foreground">{t(`trustBlock.items.${item}.title`)}</h3>
                                    <p className="mt-1.5 leading-relaxed text-foreground-muted">{t(`trustBlock.items.${item}.text`)}</p>
                                </li>
                            ))}
                        </ul>
                    </div>
                </section>

                {/* plans: a comparison table on wide screens, one block per plan on phones */}
                <section id="planos" className="scroll-mt-20 border-t border-border bg-surface">
                    <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-24">
                        <h2 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">{t("plans.title")}</h2>
                        <p className="mt-4 max-w-2xl text-lg text-foreground-muted">{t("plans.subtitle")}</p>

                        <table className="mt-12 hidden w-full table-fixed border-collapse text-left md:table">
                            <caption className="sr-only">{t("plans.title")}</caption>
                            <thead>
                                <tr className="border-b-2 border-ink">
                                    <td className="w-[28%]" />
                                    {planIds.map(id => (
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
                                        {planIds.map(id => (
                                            <td key={id} className="px-4 py-4 text-foreground">{t(`plans.values.${id}.${row}`)}</td>
                                        ))}
                                    </tr>
                                ))}
                                <tr className="border-b border-border">
                                    <th scope="row" className="py-4 pr-4 font-medium text-foreground-muted"><PaybackLabel /></th>
                                    {planIds.map(id => (
                                        <td key={id} className="px-4 py-4"><PaybackCount planPrice={plans.find(p => p.id === id)?.price?.base ?? null} /></td>
                                    ))}
                                </tr>
                            </tbody>
                        </table>

                        <div className="hidden md:block"><RecommendedNote /></div>

                        <div className="mt-10 grid gap-8 md:hidden">
                            {planIds.map(id => (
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

                <section id="perguntas" className="scroll-mt-20 border-t border-border">
                    <div className="mx-auto grid max-w-6xl gap-10 px-4 py-20 sm:px-6 lg:grid-cols-[1fr_2fr] lg:py-24">
                        <h2 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">{t("faq.title")}</h2>
                        <div className="divide-y divide-border border-y border-border">
                            {faqs.map(q => (
                                <details key={q} className="group py-1">
                                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-semibold text-foreground transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden">
                                        {t(`faq.items.${q}.q`)}
                                        <span className="text-xl leading-none text-foreground-subtle transition-transform group-open:rotate-45 group-hover:text-primary" aria-hidden="true">+</span>
                                    </summary>
                                    <p className="max-w-[40rem] pb-5 leading-relaxed text-foreground-muted">{t(`faq.items.${q}.a`)}</p>
                                </details>
                            ))}
                        </div>
                    </div>
                </section>

                {/* closing call over the shop floor; the photo is always dark, so colors are fixed here */}
                <section className="relative isolate overflow-hidden border-t border-border text-[#faf9f7]">
                    <Image
                        src="/landing/final-interior.jpg"
                        alt={t("finalPhotoAlt")}
                        fill
                        sizes="100vw"
                        className="-z-10 object-cover"
                    />
                    <div className="absolute inset-0 -z-10 bg-[#2a1f1b]/80" aria-hidden="true" />
                    <div className="mx-auto max-w-6xl px-4 py-24 sm:px-6 lg:py-32">
                        <h2 className="max-w-3xl text-balance font-display text-4xl font-extrabold tracking-tight sm:text-5xl">{t("final.title")}</h2>
                        <p className="mt-4 max-w-xl text-lg text-[#e8ded7]">{t("finalSubtitle")}</p>
                        <div className="mt-9 flex flex-wrap items-center gap-x-5 gap-y-3">
                            <Link href="/register" className="inline-flex items-center justify-center rounded-xl bg-[#faf9f7] px-6 py-3.5 text-base font-semibold text-[#2a1f1b] transition hover:bg-highlight hover:text-highlight-foreground motion-safe:hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#faf9f7]">
                                {t("cta")}
                            </Link>
                            <p className="text-sm text-[#e8ded7]">{t("ctaNote")}</p>
                        </div>
                    </div>
                </section>
            </main>

            <Footer />
        </div>
    )
}

// a phone frame around a real screenshot (390x844 at 2x)
function Phone({ src, alt }: { src: string; alt: string }) {
    return (
        <div className="mx-auto w-full max-w-[260px] overflow-hidden rounded-[2rem] border-[6px] border-ink bg-surface shadow-[0_24px_48px_-28px_rgba(42,31,27,0.6)]">
            <Image src={src} alt={alt} width={780} height={1688} sizes="260px" className="block w-full" />
        </div>
    )
}

function StepText({ n, title, text }: { n: number; title: string; text: string }) {
    return (
        <div className="mx-auto mt-5 flex max-w-[260px] gap-3">
            <span className="font-display text-3xl font-extrabold leading-none text-primary-muted" aria-hidden="true">{n}</span>
            <div>
                <h3 className="font-display text-lg font-bold text-foreground">{title}</h3>
                <p className="mt-1 leading-relaxed text-foreground-muted">{text}</p>
            </div>
        </div>
    )
}

// the real reminder template as a received chat message (white, tail top-left); fixed colors like the app it imitates
function ReminderBubble({ from, text }: { from: string; text: string }) {
    return (
        <div className="relative rounded-xl rounded-tl-none bg-white p-3 text-sm leading-snug text-[#111b21] shadow-[0_16px_32px_-18px_rgba(42,31,27,0.6)]">
            <span className="absolute -left-2 top-0 h-0 w-0 border-r-[10px] border-t-[10px] border-r-white border-t-transparent" aria-hidden="true" />
            <p className="mb-1 text-[13px] font-semibold text-[#0e6e73]">{from}</p>
            <p>{text}</p>
            <p className="mt-1 text-right text-[11px] text-[#667781]">18:02</p>
        </div>
    )
}

// a WhatsApp chat screen with the reminder, same frame and size as the screenshots
function ChatPhone({ business, day, text }: { business: string; day: string; text: string }) {
    return (
        <div className="mx-auto flex aspect-390/844 w-full max-w-[260px] flex-col overflow-hidden rounded-[2rem] border-[6px] border-ink bg-[#efeae2] shadow-[0_24px_48px_-28px_rgba(42,31,27,0.6)]">
            <div className="flex items-center gap-2.5 bg-[#0e6e73] px-3 pb-3 pt-6 text-[#faf9f7]">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#2a1f1b] text-xs font-bold">BN</span>
                <span className="truncate text-sm font-semibold">{business}</span>
            </div>
            <div className="flex flex-col gap-3 p-3">
                <span className="self-center rounded-md bg-white/80 px-2 py-0.5 text-[11px] text-[#54656f]">{day}</span>
                <div className="rounded-xl rounded-tl-sm bg-white p-3 text-[13px] leading-snug text-[#111b21] shadow-sm">
                    <p>{text}</p>
                    <p className="mt-1 text-right text-[10px] text-[#667781]">18:02</p>
                </div>
            </div>
        </div>
    )
}
