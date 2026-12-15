import Link from "next/link"
import Image from "next/image"
import { Check, X } from "lucide-react"
import { getTranslations } from "next-intl/server"
import SiteHeader from "@/components/landing/SiteHeader"
import NoShowCalculator from "@/components/landing/NoShowCalculator"
import ClientSteps from "@/components/landing/ClientSteps"
import { Phone } from "@/components/landing/PhoneFrames"
import PlansSection, { navyCta } from "@/components/landing/PlansSection"
import { paidPlanIds } from "@/lib/plans"
import JsonLd from "@/components/JsonLd"
import Footer from "@/components/Footer"
import { BRAND } from "@/lib/brand"
import { guides, type GuideSlug } from "@/lib/guides"
import { breadcrumbLd, organizationLd } from "@/lib/seo"
import { SITE_URL } from "@/lib/site"
import { getPlans } from "@/lib/serverApi"

// photos: public/landing (credits in public/landing/CREDITS.md)
const tiles = [
    { id: "barbershop", href: "/barbearia", src: "/landing/tile-barbershop.jpg" },
    { id: "salon", href: "/salao", src: "/landing/tile-salon.jpg" },
    { id: "nails", href: "/manicure", src: "/landing/tile-nails.jpg" },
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
const trustItems = ["support", "card", "data", "beta"] as const
const faqs = ["card", "tryFirst", "app", "fit", "staff", "quota", "data"] as const
// the guide that answers that trade's next question
const nicheGuide: Record<Niche, GuideSlug> = {
    barbearia: "comissao-de-barbeiro",
    salao: "como-diminuir-faltas",
    manicure: "link-de-agendamento-instagram-whatsapp",
    estetica: "mensagem-de-lembrete-whatsapp",
}
const sectionTitle = "max-w-3xl text-balance font-display text-4xl font-extrabold tracking-tight text-ink sm:text-5xl"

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

    const calcPlans = paidPlanIds.flatMap(id => {
        const p = plans.find(plan => plan.id === id)?.price
        return p ? [{ name: t(`plans.names.${id}`), price: p.base }] : []
    })

    // structured data for search engines and AI assistants: who publishes it, the product with its prices, and the FAQ
    const jsonLd = [
        { "@context": "https://schema.org", ...organizationLd },
        niche
            ? breadcrumbLd([{ name: t(`niches.${niche}.kicker`), path: `/${niche}` }])
            : { "@context": "https://schema.org", "@type": "WebSite", name: BRAND, url: SITE_URL, inLanguage: "pt-BR", publisher: { "@id": organizationLd["@id"] } },
        {
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            name: BRAND,
            url: SITE_URL,
            image: `${SITE_URL}/opengraph-image`,
            applicationCategory: "BusinessApplication",
            operatingSystem: "Web, Android, iOS",
            description: heroSubtitle,
            publisher: { "@id": organizationLd["@id"] },
            offers: [
                { "@type": "Offer", name: t("plans.names.FREE"), price: 0, priceCurrency: "BRL" },
                ...paidPlanIds.flatMap(id => {
                    const p = plans.find(plan => plan.id === id)?.price
                    return p ? [{ "@type": "Offer", name: t(`plans.names.${id}`), price: p.base, priceCurrency: p.currency }] : []
                }),
            ],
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
            <JsonLd data={jsonLd} />
            <SiteHeader />

            <main className="flex-1">
                {/* hero: navy page of the book; the sheet where one no-show gets struck and rebooked hangs over its edge */}
                <section className="on-navy relative isolate">
                    <div className="plans-band absolute inset-x-0 bottom-20 top-0 -z-10 lg:bottom-28" aria-hidden="true" />
                    <div className="mx-auto grid max-w-6xl gap-12 px-4 pt-12 sm:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:items-end lg:gap-16 lg:pt-20">
                        <div className="lg:self-start lg:pb-48">
                            <h1 className="text-balance font-display text-[2.75rem] font-extrabold leading-[1.02] tracking-tight sm:text-6xl xl:text-[4.4rem]">
                                {/* what it is, in the words people search for; the headline alone doesn't say */}
                                <span className="mb-4 block font-sans text-lg font-semibold leading-snug tracking-normal text-link sm:text-xl">{niche ? t(`niches.${niche}.kicker`) : t("hero.kicker")}</span>
                                {heroTitle}
                            </h1>
                            <p className="mt-6 max-w-[34rem] text-lg leading-relaxed text-foreground-muted">
                                {heroSubtitle}
                            </p>
                            <div className="mt-8">
                                <Link href="/register" className={navyCta}>{t("cta")}</Link>
                            </div>
                            <ul className="mt-7 grid max-w-lg gap-x-6 gap-y-2.5 text-sm sm:grid-cols-2">
                                {(t.raw("trust") as string[]).map(item => (
                                    <li key={item} className="flex items-center gap-2">
                                        <Check className="h-4 w-4 shrink-0 text-link" aria-hidden="true" />
                                        {item}
                                    </li>
                                ))}
                            </ul>
                        </div>

                        <div>
                            <div className="mb-5 ml-auto hidden max-w-sm rounded-xl rounded-tr-sm bg-[#d9fdd3] p-4 text-sm leading-snug text-[#111b21] shadow-[0_24px_48px_-24px_rgba(5,12,40,0.8)] lg:block">
                                <p className="font-semibold text-[#075e54]">{t("heroReminder.from")}</p>
                                <p className="mt-1">{t("heroReminder.text")}</p>
                            </div>
                            <AgendaPage
                                day={t("agenda.day")}
                                entries={t.raw(niche ? `niches.${niche}.agenda.entries` : "agenda.entries") as { time: string; text: string }[]}
                                missed={t("agenda.missed")}
                                moved={niche ? t(`niches.${niche}.agenda.moved`) : t("agenda.moved")}
                            />
                        </div>
                    </div>
                </section>

                {/* what no-shows cost: a ledger sheet, totals in pen blue and losses in margin red */}
                <section>
                    <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-24">
                        <h2 className="max-w-3xl text-balance font-display text-4xl font-extrabold tracking-tight text-ink sm:text-6xl">{t("calc.title")}</h2>
                        <p className="mt-3 text-lg text-foreground-muted">{t("calc.subtitle")}</p>
                        <div className="mt-12">
                            <NoShowCalculator plans={calcPlans} />
                        </div>
                    </div>
                </section>

                {niche ? <NicheSection niche={niche} /> : <CompareSection />}

                {/* the client's side: real screens of the booking page, plus the reminder message */}
                <section className="on-navy plans-band">
                    <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-24">
                        <h2 className={sectionTitle}>{t("client.title")}</h2>
                        <p className="mt-4 max-w-2xl text-lg text-foreground-muted">{t("client.subtitle")}</p>
                        <ClientSteps
                            label={t("client.title")}
                            chat={{ business: t("client.chat.business"), day: t("client.chat.day"), text: t("client.chat.text") }}
                            steps={clientSteps.map(step => ({
                                ...step,
                                title: t(`client.steps.${step.id}.title`),
                                text: t(`client.steps.${step.id}.text`),
                                alt: step.src ? t(`client.steps.${step.id}.alt`) : "",
                            }))}
                        />
                    </div>
                </section>

                {/* the owner's side: each card is one thing they check, with its real screen running off the edge */}
                <section id="recursos" className="scroll-mt-16">
                    <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-24">
                        <h2 className={sectionTitle}>{t("day.title")}</h2>
                        <p className="mt-4 max-w-2xl text-lg text-foreground-muted">{t("day.subtitle")}</p>
                        <ul className="mt-12 grid gap-5 lg:grid-cols-3">
                            <li className="flex flex-col overflow-hidden rounded-sm border border-border-strong bg-surface lg:col-span-2">
                                <OwnerText title={t("day.items.team.title")} text={t("day.items.team.text")} muted="text-foreground-muted" />
                                <Image src="/landing/app-agenda-2026-12.png" alt={t("day.agendaAlt")} width={2560} height={1600}
                                    sizes="(min-width: 1024px) 760px, 100vw"
                                    className="ml-6 mt-auto aspect-4/3 w-full max-w-none rounded-tl-sm border-l border-t border-border object-cover object-left-top sm:ml-8 sm:aspect-16/10" />
                            </li>
                            <li className="plans-band flex flex-col overflow-hidden rounded-sm text-white">
                                <OwnerText title={t("day.items.today.title")} text={t("day.items.today.text")} muted="text-[#cdd8f5]" />
                                <div className="mt-auto h-[26rem] overflow-hidden px-8">
                                    <Phone src="/landing/app-dia-celular-2026-12.png" alt={t("day.diaAlt")} />
                                </div>
                            </li>
                            <li className="grid overflow-hidden rounded-sm bg-[#1c3faa] text-white lg:col-span-3 lg:grid-cols-[1fr_2fr]">
                                <OwnerText title={t("day.items.cash.title")} text={t("day.items.cash.text")} muted="text-white/85" />
                                <Image src="/landing/app-financeiro-2026-12.png" alt={t("day.financeiroAlt")} width={2560} height={1600}
                                    sizes="(min-width: 1024px) 760px, 100vw"
                                    className="ml-6 aspect-4/3 w-full max-w-none rounded-tl-sm object-cover object-left-top sm:ml-8 sm:aspect-16/9 lg:ml-0 lg:mt-10" />
                            </li>
                        </ul>
                    </div>
                </section>

                {/* who it is for: three photos that open the trade pages, then the rest of the trades */}
                <section className="border-t border-border bg-surface">
                    <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-24">
                        <h2 className={sectionTitle}>{t("band.title")}</h2>
                        <ul className="mt-10 grid gap-4 sm:grid-cols-3">
                            {tiles.map(tile => (
                                <li key={tile.id}>
                                    <Link href={tile.href} className="group relative block overflow-hidden rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary">
                                        <Image
                                            src={tile.src}
                                            alt={t(`tiles.${tile.id}.alt`)}
                                            width={800}
                                            height={1000}
                                            sizes="(min-width: 1152px) 360px, (min-width: 640px) 31vw, 100vw"
                                            className="aspect-16/10 w-full object-cover transition-transform sm:aspect-4/5 duration-500 group-hover:scale-[1.03] motion-reduce:transition-none"
                                        />
                                        <span className="absolute bottom-0 left-0 bg-[#1c3faa] px-5 py-3 font-display text-2xl font-bold text-white transition-colors group-hover:bg-[#0f2566]">
                                            {t(`tiles.${tile.id}.label`)}
                                        </span>
                                    </Link>
                                </li>
                            ))}
                        </ul>
                        <h3 className="mt-14 text-base font-semibold text-foreground-muted">{t("othersTitle")}</h3>
                        <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 font-display text-2xl font-bold leading-snug text-ink sm:text-3xl">
                            {(t.raw("band.types") as string[]).slice(3).map(type => (
                                <span key={type} className="cursor-default underline decoration-link/0 decoration-2 underline-offset-4 transition-[text-decoration-color] duration-300 hover:decoration-link">
                                    {type}
                                </span>
                            ))}
                        </p>
                    </div>
                </section>

                <section className="border-t border-border">
                    <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-24">
                        <h2 className={sectionTitle}>{t("trustBlock.title")}</h2>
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

                <section id="perguntas" className="scroll-mt-16 border-t border-border bg-surface">
                    <div className="mx-auto grid max-w-6xl gap-10 px-4 py-20 sm:px-6 lg:grid-cols-[1fr_2fr] lg:py-24">
                        <h2 className={sectionTitle}>{t("faq.title")}</h2>
                        <div className="divide-y divide-border border-y border-border">
                            {faqList.map(item => (
                                <details key={item.q} className="group py-1">
                                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-semibold text-foreground transition-colors hover:text-link focus-visible:outline-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden">
                                        {item.q}
                                        <span className="text-xl leading-none text-foreground-subtle transition-transform group-open:rotate-45 group-hover:text-link" aria-hidden="true">+</span>
                                    </summary>
                                    <p className="max-w-[40rem] pb-5 leading-relaxed text-foreground-muted">{item.a}</p>
                                </details>
                            ))}
                        </div>
                    </div>
                </section>

                {/* closing call over the shop floor; the photo is always dark, so colors are fixed here */}
                <section className="relative isolate overflow-hidden text-white">
                    <Image
                        src="/landing/final-interior.jpg"
                        alt={t("finalPhotoAlt")}
                        fill
                        sizes="100vw"
                        className="-z-10 object-cover"
                    />
                    <div className="absolute inset-0 -z-10 bg-[#0f2566]/85" aria-hidden="true" />
                    <div className="mx-auto max-w-6xl px-4 py-24 sm:px-6 lg:py-32">
                        <h2 className="max-w-3xl text-balance font-display text-4xl font-extrabold tracking-tight sm:text-6xl">{t("final.title")}</h2>
                        <p className="mt-4 max-w-xl text-lg text-[#cdd8f5]">{t("finalSubtitle")}</p>
                        <div className="mt-9 flex flex-wrap items-center gap-x-5 gap-y-3">
                            <Link href="/register" className={navyCta}>{t("cta")}</Link>
                            <p className="text-sm text-[#d6deef]">{t("ctaNote")}</p>
                        </div>
                    </div>
                </section>
            </main>

            <Footer />
        </div>
    )
}

// before and after: the old way on a dull sheet, the new one in pen blue, a step ahead
async function CompareSection() {
    const t = await getTranslations("landing")
    return (
        <section className="border-t border-border bg-surface">
            <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-24">
                <h2 className={sectionTitle}>{t("compare.title")}</h2>
                <div className="mt-12 grid gap-5 lg:grid-cols-2 lg:gap-0">
                    <div className="rounded-sm border border-dashed border-border-strong bg-background p-6 sm:p-10 lg:my-6">
                        <h3 className="font-display text-2xl font-bold text-foreground-muted">{t("compare.before")}</h3>
                        <ul className="mt-6 grid gap-6">
                            {compareRows.map(row => (
                                <li key={row} className="flex gap-3 text-foreground-muted">
                                    <X className="mt-1 h-5 w-5 shrink-0 text-highlight" aria-hidden="true" />
                                    <span className="line-through decoration-highlight/60">{t(`compare.items.${row}.before`)}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                    <div className="rounded-sm bg-[#1c3faa] p-6 text-white shadow-[0_32px_56px_-24px_rgba(15,37,102,0.75)] sm:p-10 lg:py-14">
                        <h3 className="font-display text-3xl font-extrabold">{t("compare.after")}</h3>
                        <ul className="mt-6 grid gap-6 text-lg font-medium leading-snug">
                            {compareRows.map(row => (
                                <li key={row} className="flex gap-3">
                                    <Check className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                                    {t(`compare.items.${row}.after`)}
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>
            </div>
        </section>
    )
}

// trade pages only: how the product fits that trade, next to a sample menu with typical durations
async function NicheSection({ niche }: { niche: Niche }) {
    const t = await getTranslations(`landing.niches.${niche}`)
    const items = t.raw("inside.items") as { title: string; text: string }[]
    const menu = t.raw("inside.menu") as { name: string; time: string }[]
    const guide = nicheGuide[niche]
    return (
        <section className="border-t border-border bg-surface">
            <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-24">
                <h2 className={sectionTitle}>{t("inside.title")}</h2>
                <div className="mt-12 grid gap-12 lg:grid-cols-[1.5fr_1fr] lg:items-start lg:gap-16">
                    <ul className="grid gap-x-10 gap-y-9 sm:grid-cols-2">
                        {items.map(item => (
                            <li key={item.title}>
                                <h3 className="font-display text-xl font-bold text-ink">{item.title}</h3>
                                <p className="mt-2 leading-relaxed text-foreground-muted">{item.text}</p>
                            </li>
                        ))}
                    </ul>
                    <div className="rounded-sm bg-[#1c3faa] p-6 text-white shadow-[0_32px_56px_-24px_rgba(15,37,102,0.75)] sm:p-8">
                        <h3 className="font-display text-2xl font-bold">{t("inside.menuTitle")}</h3>
                        <dl className="mt-5 divide-y divide-white/25 border-y border-white/25">
                            {menu.map(m => (
                                <div key={m.name} className="flex justify-between gap-4 py-3">
                                    <dt>{m.name}</dt>
                                    <dd className="shrink-0 font-semibold tabular-nums">{m.time}</dd>
                                </div>
                            ))}
                        </dl>
                        <p className="mt-4 text-sm leading-relaxed text-white/85">{t("inside.menuNote")}</p>
                    </div>
                </div>
                <p className="mt-12" lang="pt-BR">
                    <Link href={`/guia/${guide}`} className="font-semibold text-link underline decoration-primary-muted underline-offset-4 hover:decoration-2">{guides[guide].title}</Link>
                </p>
            </div>
        </section>
    )
}

function OwnerText({ title, text, muted }: { title: string; text: string; muted: string }) {
    return (
        <div className="p-6 sm:p-8">
            <h3 className="font-display text-2xl font-bold">{title}</h3>
            <p className={`mt-2 max-w-md leading-relaxed ${muted}`}>{text}</p>
        </div>
    )
}

// a page of the paper book: ruled lines, red margin, entries in pen. On load the red pen strikes the no-show
// and a note says it was rebooked; with reduced motion the final state shows at once.
function AgendaPage({ day, entries, missed, moved }: { day: string; entries: { time: string; text: string }[]; missed: string; moved: string }) {
    // the second entry is the one that did not show up
    const struck = 1
    return (
        <div className="paper relative mx-auto w-full max-w-md overflow-hidden bg-surface shadow-[0_32px_64px_-28px_rgba(5,12,40,0.7)] lg:max-w-none" aria-label={day}>
            <div className="border-b-2 border-primary px-6 py-4 pl-16">
                <p className="font-display text-2xl font-extrabold text-ink">{day}</p>
            </div>
            <div className="paper-ruled relative pl-16 pr-6 font-hand text-[1.65rem] leading-[2.5rem] text-link">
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
