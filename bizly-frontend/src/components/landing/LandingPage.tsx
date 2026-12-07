import Link from "next/link"
import Image from "next/image"
import { Check, X } from "lucide-react"
import { getTranslations } from "next-intl/server"
import SiteHeader from "@/components/landing/SiteHeader"
import NoShowCalculator from "@/components/landing/NoShowCalculator"
import PlansSection, { planIds, primaryCta } from "@/components/landing/PlansSection"
import Footer from "@/components/Footer"
import { BRAND } from "@/lib/brand"
import { SITE_URL } from "@/lib/site"
import { getPlans } from "@/lib/serverApi"

// photos: public/landing (credits in public/landing/CREDITS.md)
const tiles = [
    { id: "barbershop", src: "/landing/tile-barbershop.jpg" },
    { id: "salon", src: "/landing/tile-salon.jpg" },
    { id: "nails", src: "/landing/tile-nails.jpg" },
] as const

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


// Trade pages (/barbearia, /salao...) reuse the landing with their own headline and extra questions.
export const niches = ["barbearia", "salao", "manicure", "estetica"] as const
export type Niche = (typeof niches)[number]

export default async function LandingPage({ niche }: { niche?: Niche }) {
    const t = await getTranslations("landing")
    const plans = await getPlans()

    const heroTitle = niche ? t(`niches.${niche}.title`) : t("hero.title")
    const heroSubtitle = niche ? t(`niches.${niche}.subtitle`) : t("hero.subtitle")
    const faqList = [
        ...(niche ? (["q1", "q2"] as const).map(k => ({ q: t(`niches.${niche}.faq.${k}.q`), a: t(`niches.${niche}.faq.${k}.a`) })) : []),
        ...faqs.map(k => ({ q: t(`faq.items.${k}.q`), a: t(`faq.items.${k}.a`) })),
    ]

    const calcPlans = planIds.flatMap(id => {
        const p = plans.find(plan => plan.id === id)?.price
        return p ? [{ name: t(`plans.names.${id}`), price: p.base }] : []
    })

    // structured data for search engines and AI assistants: the product with its prices, and the FAQ
    const jsonLd = [
        {
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            name: BRAND,
            url: SITE_URL,
            applicationCategory: "BusinessApplication",
            operatingSystem: "Web, Android, iOS",
            description: heroSubtitle,
            offers: planIds.flatMap(id => {
                const p = plans.find(plan => plan.id === id)?.price
                return p ? [{ "@type": "Offer", name: t(`plans.names.${id}`), price: p.base, priceCurrency: p.currency }] : []
            }),
        },
        {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: faqList.map(item => ({
                "@type": "Question",
                name: item.q,
                acceptedAnswer: { "@type": "Answer", text: item.a },
            })),
        },
    ]

    return (
        <div className="flex min-h-screen flex-col bg-background text-foreground">
            {/* "<" escaped so text from the translations can never close the script tag */}
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
            <SiteHeader />

            <main className="flex-1">
                {/* hero: a page of the paper appointment book, where one no-show gets struck and rebooked */}
                <section className="mx-auto grid max-w-6xl gap-12 px-4 pt-12 pb-20 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-16 lg:pt-16 lg:pb-24">
                    <div>
                        <h1 className="font-display text-[2.6rem] font-extrabold leading-[1.05] tracking-tight text-ink sm:text-6xl lg:text-[3.5rem] xl:text-[4rem]">
                            {heroTitle}
                        </h1>
                        <p className="mt-6 max-w-[34rem] text-lg leading-relaxed text-foreground-muted">
                            {heroSubtitle}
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

                    <AgendaPage
                        day={t("agenda.day")}
                        entries={t.raw("agenda.entries") as { time: string; text: string }[]}
                        missed={t("agenda.missed")}
                        moved={t("agenda.moved")}
                    />
                </section>

                {/* what no-shows cost: a ledger sheet, totals in pen blue and losses in margin red */}
                <section className="border-y border-border bg-surface">
                    <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-24">
                        <h2 className="max-w-2xl font-display text-4xl font-extrabold text-ink sm:text-6xl">{t("calc.title")}</h2>
                        <p className="mt-3 text-lg text-foreground-muted">{t("calc.subtitle")}</p>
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
                        {/* phones see the phone app; the desktop screenshots start at md */}
                        <div className="mx-auto mt-10 w-64 md:hidden">
                            <Phone src="/landing/app-dia-celular.png" alt={t("day.diaAlt")} />
                        </div>
                        <div className="relative mt-12 hidden md:block lg:pr-28">
                            <Image
                                src="/landing/app-agenda.png"
                                alt={t("day.agendaAlt")}
                                width={2560}
                                height={1600}
                                sizes="(min-width: 1152px) 1000px, 100vw"
                                className="w-full rounded-sm border border-border shadow-[0_30px_60px_-30px_rgba(27,31,42,0.45)]"
                            />
                            <div className="absolute -bottom-10 right-0 hidden w-56 lg:block">
                                <Phone src="/landing/app-dia-celular.png" alt={t("day.diaAlt")} />
                            </div>
                        </div>
                        <ul className="mt-12 grid gap-8 md:mt-16 md:grid-cols-3">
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
                            className="mt-12 hidden w-full rounded-sm border border-border md:block"
                        />
                    </div>
                </section>

                {/* who it is for: three photos, then the rest of the trades */}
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
                                        className="aspect-4/5 w-full rounded-sm object-cover"
                                    />
                                    <p className="mt-3 font-display text-xl font-bold text-ink">{t(`tiles.${tile.id}.label`)}</p>
                                </li>
                            ))}
                        </ul>
                        <h3 className="mt-14 text-base font-semibold text-foreground-muted">{t("othersTitle")}</h3>
                        <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 font-display text-2xl font-bold leading-snug text-ink sm:text-3xl">
                            {(t.raw("band.types") as string[]).slice(3).map(type => (
                                <span key={type} className="cursor-default underline decoration-primary/0 decoration-2 underline-offset-4 transition-[text-decoration-color] duration-300 hover:decoration-primary">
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

                <PlansSection plans={plans} />

                <section id="perguntas" className="scroll-mt-20 border-t border-border">
                    <div className="mx-auto grid max-w-6xl gap-10 px-4 py-20 sm:px-6 lg:grid-cols-[1fr_2fr] lg:py-24">
                        <h2 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">{t("faq.title")}</h2>
                        <div className="divide-y divide-border border-y border-border">
                            {faqList.map(item => (
                                <details key={item.q} className="group py-1">
                                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-semibold text-foreground transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden">
                                        {item.q}
                                        <span className="text-xl leading-none text-foreground-subtle transition-transform group-open:rotate-45 group-hover:text-primary" aria-hidden="true">+</span>
                                    </summary>
                                    <p className="max-w-[40rem] pb-5 leading-relaxed text-foreground-muted">{item.a}</p>
                                </details>
                            ))}
                        </div>
                    </div>
                </section>

                {/* closing call over the shop floor; the photo is always dark, so colors are fixed here */}
                <section className="relative isolate overflow-hidden border-t border-border text-[#f7f8fb]">
                    <Image
                        src="/landing/final-interior.jpg"
                        alt={t("finalPhotoAlt")}
                        fill
                        sizes="100vw"
                        className="-z-10 object-cover"
                    />
                    <div className="absolute inset-0 -z-10 bg-[#1b1f2a]/80" aria-hidden="true" />
                    <div className="mx-auto max-w-6xl px-4 py-24 sm:px-6 lg:py-32">
                        <h2 className="max-w-3xl text-balance font-display text-4xl font-extrabold tracking-tight sm:text-5xl">{t("final.title")}</h2>
                        <p className="mt-4 max-w-xl text-lg text-[#d6deef]">{t("finalSubtitle")}</p>
                        <div className="mt-9 flex flex-wrap items-center gap-x-5 gap-y-3">
                            <Link href="/register" className="inline-flex items-center justify-center rounded-sm bg-[#f7f8fb] px-6 py-3.5 text-base font-semibold text-[#1b1f2a] transition-colors hover:bg-[#d6deef] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f7f8fb]">
                                {t("cta")}
                            </Link>
                            <p className="text-sm text-[#d6deef]">{t("ctaNote")}</p>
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
        <div className="mx-auto w-full max-w-[260px] overflow-hidden rounded-[2rem] border-[6px] border-ink bg-surface shadow-[0_24px_48px_-28px_rgba(27,31,42,0.6)]">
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

// a WhatsApp chat screen with the reminder, same frame and size as the screenshots
function ChatPhone({ business, day, text }: { business: string; day: string; text: string }) {
    return (
        <div className="mx-auto flex aspect-390/844 w-full max-w-[260px] flex-col overflow-hidden rounded-[2rem] border-[6px] border-ink bg-[#efeae2] shadow-[0_24px_48px_-28px_rgba(27,31,42,0.6)]">
            <div className="flex items-center gap-2.5 bg-[#075e54] px-3 pb-3 pt-6 text-[#f7f8fb]">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1b1f2a] text-xs font-bold">BN</span>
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

// a page of the paper book: ruled lines, red margin, entries in pen. On load the red pen strikes the no-show
// and a note says it was rebooked; with reduced motion the final state shows at once.
function AgendaPage({ day, entries, missed, moved }: { day: string; entries: { time: string; text: string }[]; missed: string; moved: string }) {
    // the second entry is the one that did not show up
    const struck = 1
    return (
        <div className="relative mx-auto w-full max-w-md border border-border bg-surface shadow-[0_30px_60px_-40px_rgba(27,31,42,0.5)] lg:max-w-none" aria-label={day}>
            <div className="border-b-2 border-primary px-6 py-4 pl-16">
                <p className="font-display text-2xl font-extrabold text-ink">{day}</p>
            </div>
            <div className="paper-ruled relative pl-16 pr-6 font-hand text-[1.65rem] leading-[2.5rem] text-primary">
                {/* the red margin line */}
                <span className="absolute inset-y-0 left-12 w-px bg-highlight" aria-hidden="true" />
                <ul>
                    {entries.map((e, i) => (
                        <li key={e.time} className="flex gap-4 whitespace-nowrap">
                            <span className="w-14 tabular-nums">{e.time}</span>
                            {i === struck ? (
                                <span className="flex">
                                    <span className="relative">{e.text}<span className="absolute left-[-0.25rem] right-[-0.25rem] top-1/2 h-[3px] origin-left -rotate-2 rounded-full bg-highlight motion-safe:animate-[strike_0.5s_ease-out_0.8s_both]" aria-hidden="true" /></span>
                                    <span className="ml-3 font-bold text-highlight motion-safe:animate-[ink-in_0.4s_ease-out_1.4s_both]">{missed}</span>
                                </span>
                            ) : (
                                <span className="truncate">{e.text}</span>
                            )}
                        </li>
                    ))}
                    <li className="text-[1.35rem] text-foreground-muted motion-safe:animate-[ink-in_0.5s_ease-out_2s_both]">{moved}</li>
                </ul>
            </div>
        </div>
    )
}
