import { GuideIndex } from "@/components/landing/Article"
import { pageMetadata } from "@/lib/seo"

const title = "Guias para barbearia, salão e quem atende com hora marcada"
const description = "Textos curtos e diretos sobre faltas, lembretes, comissão, plano mensal e agendamento pelo link."

export const generateMetadata = () => pageMetadata({ title, description, path: "/guia", absolute: true })

export default function Page() {
    return <GuideIndex title={title} description={description} />
}
