import Link from "next/link"
import JsonLd from "@/components/JsonLd"
import { primaryCta } from "@/components/landing/PlansSection"
import PublicPage, { FaqList, prose } from "@/components/landing/PublicPage"
import { breadcrumbLd, faqLd, organizationLd, pageMetadata } from "@/lib/seo"
import { SITE_URL } from "@/lib/site"
import CommissionCalculator from "./CommissionCalculator"

const path = "/ferramentas/comissao"
const title = "Calculadora de comissão para barbearia e salão"
const description = "Veja quanto o profissional recebe, quanto sobra para a casa e até que percentual dá para pagar. Grátis e sem cadastro."

export const generateMetadata = () => pageMetadata({ title, description, path, absolute: true })

const faqs = [
    { q: "Como calcular a comissão de um barbeiro?", a: "Multiplique o valor do serviço pelo percentual combinado. Num corte de R$ 50 com 40% de comissão, o barbeiro recebe R$ 20. Com 120 cortes no mês, são R$ 2.400." },
    { q: "A taxa da maquininha sai da comissão?", a: "Depende do que vocês combinaram. Se a taxa é descontada antes, a comissão é calculada sobre o valor que sobrou: num corte de R$ 50 com taxa de 3% e 40% de comissão, o barbeiro recebe R$ 19,40 em vez de R$ 20." },
    { q: "Como saber o custo da casa por atendimento?", a: "Some aluguel, luz, água, produtos e as outras contas do mês e divida pelo total de atendimentos da casa. R$ 4.500 de contas e 300 atendimentos dão R$ 15 por atendimento." },
]

export default function Page() {
    return (
        <PublicPage title={title} description={description}>
            <JsonLd data={{
                "@context": "https://schema.org",
                "@type": "WebApplication",
                name: title,
                description,
                url: `${SITE_URL}${path}`,
                applicationCategory: "BusinessApplication",
                operatingSystem: "Web",
                inLanguage: "pt-BR",
                isAccessibleForFree: true,
                offers: { "@type": "Offer", price: 0, priceCurrency: "BRL" },
                publisher: organizationLd,
            }} />
            <JsonLd data={faqLd(faqs)} />
            <JsonLd data={breadcrumbLd([{ name: "Calculadora de comissão", path }])} />
            <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
                <CommissionCalculator />
            </div>
            <section className="border-t border-border bg-surface">
                <div className={`mx-auto max-w-2xl px-4 pb-20 pt-6 sm:px-6 ${prose}`}>
                    <h2>Como a conta é feita</h2>
                    <p>
                        De cada atendimento saem três partes: a taxa da maquininha, a comissão e o custo da casa. O que resta é o
                        lucro da casa com aquele atendimento. Se der negativo, o profissional atende e você paga para trabalhar.
                    </p>
                    <p>
                        O custo da casa é o número que mais gente esquece. Se a agenda esvazia, as contas são as mesmas e ele sobe, por
                        isso um percentual que funciona com a casa cheia pode dar prejuízo num mês fraco.
                    </p>
                    <p>
                        Para decidir o percentual, o que fazer com produtos e descontos e o que deixar por escrito, leia{" "}
                        <Link href="/guia/comissao-de-barbeiro">como calcular e acertar a comissão sem briga</Link>.
                    </p>
                    <h2>Perguntas comuns</h2>
                    <FaqList faqs={faqs} />
                    <h2>Para não refazer a conta todo mês</h2>
                    <p>
                        No Punctual, você define o percentual de cada um e a comissão é gravada quando o atendimento é concluído. Cada
                        profissional vê o que ganhou, sem ver o faturamento da casa.
                    </p>
                    <Link href="/register" className={`mt-8 ${primaryCta}`}>Testar 30 dias grátis</Link>
                </div>
            </section>
        </PublicPage>
    )
}
