import Link from "next/link"
import Article, { guideMetadata } from "@/components/landing/Article"

const slug = "plano-mensal-para-barbearia"
export const generateMetadata = () => guideMetadata(slug)

export default function Page() {
    return (
        <Article slug={slug} next={["comissao-de-barbeiro", "como-diminuir-faltas", "mensagem-de-lembrete-whatsapp"]}>
            <h2>Por que oferecer um plano</h2>
            <p>
                No plano mensal, o cliente paga um valor fixo e usa uma quantidade combinada de serviços. Para ele, sai mais
                barato e vira rotina. Para você, entra dinheiro no começo do mês, antes mesmo de a cadeira girar, e a semana
                de chuva pesa menos.
            </p>

            <h2>1. Descubra de quanto em quanto tempo o cliente volta</h2>
            <p>
                Olhe os seus clientes fiéis. Quem corta a cada 30 dias gasta R$ 50 por mês; quem corta toda semana gasta
                R$ 200. O plano precisa fazer o primeiro vir mais vezes sem dar de graça o que o segundo já paga.
            </p>

            <h2>2. Monte um plano com limite</h2>
            <p>
                Comece com quantidade fixa, por exemplo &quot;4 cortes por mês&quot;. O ilimitado chama atenção, mas é mais difícil
                de acertar: se alguém vier duas vezes por semana, você paga para atender. Se quiser ter um ilimitado, coloque
                um máximo por semana.
            </p>

            <h2>3. Faça a conta do preço</h2>
            <p>
                Use o custo de cada atendimento, e não só o preço da tabela. Exemplo com corte a R$ 50, comissão de 40% e
                R$ 15 de custo por atendimento:
            </p>
            <ul>
                <li>Plano de 4 cortes por R$ 140: cada corte sai por R$ 35.</li>
                <li>Comissão de 40% sobre R$ 35: R$ 14 por corte.</li>
                <li>Sobram R$ 35 − R$ 14 − R$ 15 = R$ 6 por corte, ou R$ 24 por cliente no mês.</li>
                <li>Se o cliente só usar 3 dos 4 cortes, sobram R$ 53, porque um atendimento não aconteceu.</li>
            </ul>
            <p>
                O avulso deixa R$ 15 por corte, então o plano só compensa se fizer o cliente vir mais vezes ou ocupar horários
                que ficariam vazios. Se a conta não fechar, aumente o preço ou tire um corte.
            </p>

            <h2>4. Escreva as regras</h2>
            <ul>
                <li>Quais serviços entram e quais são cobrados à parte.</li>
                <li>Se o corte não usado acumula para o mês seguinte. O mais simples é não acumular.</li>
                <li>Se falta sem aviso conta como uso.</li>
                <li>Dia do vencimento e o que acontece com a mensalidade em aberto.</li>
                <li>Como cancelar.</li>
            </ul>

            <h2>5. Combine a comissão com a equipe</h2>
            <p>
                Defina se o percentual vale sobre o valor do corte dentro do plano ou sobre a tabela. Mostre a conta com
                números antes de lançar. Há exemplos em <Link href="/guia/comissao-de-barbeiro">como calcular a comissão de barbeiro</Link>.
            </p>

            <h2>6. Comece com poucos clientes</h2>
            <p>
                Ofereça primeiro para 10 clientes que já vêm sempre. Em dois meses você sabe quantas vezes eles usam e ajusta
                o preço antes de divulgar para todo mundo.
            </p>

            <h2>Erros comuns</h2>
            <ul>
                <li>Deixar o assinante marcar só por mensagem e esquecer de anotar o uso.</li>
                <li>Lotar o sábado com assinantes e perder o cliente avulso.</li>
                <li>Continuar atendendo quem está com a mensalidade atrasada porque ninguém conferiu.</li>
            </ul>
            <p>
                No Punctual, você cria o plano, escolhe os serviços e o limite, marca cada mês como pago e o assinante agenda
                por um link só dele. Os planos de clientes fazem parte dos <Link href="/precos">planos pagos</Link>.
            </p>
        </Article>
    )
}
