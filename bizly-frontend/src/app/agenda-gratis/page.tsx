import { Check, Minus } from "lucide-react"
import Link from "next/link"
import JsonLd from "@/components/JsonLd"
import { primaryCta } from "@/components/landing/PlansSection"
import PublicPage, { FaqList, prose } from "@/components/landing/PublicPage"
import { planLimits } from "@/lib/plans"
import { breadcrumbLd, faqLd, pageMetadata } from "@/lib/seo"

const path = "/agenda-gratis"
const title = "Agenda online grátis para quem atende sozinho"
const { bookings } = planLimits.FREE
const description = `Link para o cliente marcar sozinho, agenda e cadastro de clientes, com até ${bookings} agendamentos pelo link por mês. Sem cartão e sem prazo para acabar.`

export const generateMetadata = () => pageMetadata({ title: "Agenda online grátis para barbeiro, manicure e salão", description, path })

const included = [
    "Página própria e QR code para o cliente marcar",
    "Cliente remarca e cancela sozinho, sem baixar aplicativo",
    "Agenda por dia e por semana, no celular e no computador",
    "Cadastro de clientes com histórico e observações",
    "Serviços com preço e duração",
    "Cliente fixo, com vários horários marcados de uma vez",
]
const excluded = [
    "Lembrete no WhatsApp com um toque",
    "Caixa, despesas e comissões",
    "Cartão fidelidade e lista de clientes sumidos",
    "Planos mensais para os seus clientes",
    "Mais de uma pessoa atendendo",
    "Página de agendamento sem a marca do Punctual",
]

const faqs = [
    { q: "É grátis mesmo ou é só um teste?", a: "São as duas coisas. A conta começa com 30 dias do plano Equipe completo, sem pedir cartão. Quando o teste acaba, se você não assinar, ela continua no plano Grátis, sem prazo, com os seus dados." },
    { q: `O que conta nos ${bookings} agendamentos por mês?`, a: "Só o que o cliente marca pelo link. O que você mesmo marca no painel não conta." },
    { q: "O cliente precisa criar conta?", a: "Não. Ele abre o link, escolhe o serviço e o horário e informa nome e telefone." },
    { q: "Quando vale a pena pagar?", a: "Quando as faltas começam a pesar, porque o lembrete é dos planos pagos, ou quando mais alguém passa a atender com você." },
]

export default function Page() {
    const cta = <Link href="/register" className="mt-8 inline-flex rounded-sm bg-white px-6 py-3.5 font-semibold text-[#1c3faa] transition-colors hover:bg-[#e8edf9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">Criar conta grátis</Link>
    return (
        <PublicPage title={title} description={description} action={cta}>
            <JsonLd data={faqLd(faqs)} />
            <JsonLd data={breadcrumbLd([{ name: "Agenda online grátis", path }])} />
            <section className="mx-auto grid max-w-6xl gap-6 px-4 py-14 sm:px-6 sm:py-20 md:grid-cols-2">
                <div className="rounded-sm border-2 border-primary bg-surface p-6 sm:p-8">
                    <h2 className="font-display text-3xl font-bold text-ink">O que vem no Grátis</h2>
                    <ul className="mt-5 space-y-3">
                        {included.map(i => <li key={i} className="flex gap-3"><Check className="mt-0.5 h-5 w-5 shrink-0 text-link" aria-hidden="true" />{i}</li>)}
                    </ul>
                </div>
                <div className="rounded-sm border border-border bg-surface p-6 sm:p-8">
                    <h2 className="font-display text-3xl font-bold text-ink">O que é dos planos pagos</h2>
                    <ul className="mt-5 space-y-3 text-foreground-muted">
                        {excluded.map(i => <li key={i} className="flex gap-3"><Minus className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />{i}</li>)}
                    </ul>
                    <Link href="/precos" className="mt-6 inline-block font-semibold text-link underline underline-offset-4">Ver os preços</Link>
                </div>
            </section>
            <section className="border-t border-border bg-surface">
                <div className={`mx-auto max-w-2xl px-4 pb-20 pt-6 sm:px-6 ${prose}`}>
                    <h2>Como começar</h2>
                    <ol>
                        <li>Crie a conta com nome, e-mail e o nome do negócio.</li>
                        <li>Cadastre os serviços, com preço e duração, e o horário em que você atende.</li>
                        <li>Ligue o link de agendamento e mande para os clientes.</li>
                    </ol>
                    <p>
                        Para o link render, ele precisa estar onde o cliente já procura você. Veja{" "}
                        <Link href="/guia/link-de-agendamento-instagram-whatsapp">onde colocar o link no Instagram, no WhatsApp e no Google</Link>.
                    </p>
                    <h2>Perguntas comuns</h2>
                    <FaqList faqs={faqs} />
                    <Link href="/register" className={`mt-10 ${primaryCta}`}>Criar conta grátis</Link>
                </div>
            </section>
        </PublicPage>
    )
}
