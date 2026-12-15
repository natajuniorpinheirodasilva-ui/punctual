import Link from "next/link"
import Article, { guideMetadata } from "@/components/landing/Article"

const slug = "comissao-de-barbeiro"
export const generateMetadata = () => guideMetadata(slug)

export default function Page() {
    return (
        <Article slug={slug} next={["plano-mensal-para-barbearia", "como-diminuir-faltas", "link-de-agendamento-instagram-whatsapp"]}>
            <h2>A conta básica</h2>
            <p>
                Comissão = valor do serviço × percentual combinado. Num corte de R$ 50 com 40% de comissão, o barbeiro recebe
                R$ 20 e a barbearia fica com R$ 30. Se ele fez 120 cortes no mês, são R$ 2.400 de comissão sobre R$ 6.000 de
                faturamento.
            </p>

            <h2>Como escolher o percentual</h2>
            <p>
                Não copie o número da barbearia vizinha: ele depende dos seus custos. Faça a conta ao contrário. Some o que a
                casa gasta por mês (aluguel, luz, água, produtos, taxas, sistema) e divida pelo número de atendimentos. Esse é
                o custo de cada cadeira ocupada.
            </p>
            <p>
                Exemplo: R$ 4.500 de custos e 300 atendimentos dão R$ 15 por atendimento. Num corte de R$ 50, pagando 40%
                (R$ 20), sobram R$ 30. Tirando os R$ 15 de custo, a barbearia lucra R$ 15. Com 50% de comissão, lucraria
                R$ 10. Com 60%, R$ 5: qualquer semana fraca vira prejuízo. Faça com os seus números na{" "}
                <Link href="/ferramentas/comissao">calculadora de comissão</Link>.
            </p>

            <h2>O que combinar antes de começar</h2>
            <ul>
                <li>O percentual vale sobre o preço cheio ou sobre o valor depois da taxa do cartão?</li>
                <li>Quando há desconto, quem absorve: a casa, o barbeiro ou os dois?</li>
                <li>Produto vendido tem outro percentual? O mais comum é ser menor que o do serviço, porque a casa já pagou pela mercadoria.</li>
                <li>Cliente que faltou não gera comissão, porque não entrou dinheiro.</li>
                <li>Qual é o dia do acerto: toda semana, a cada quinzena ou no fim do mês?</li>
            </ul>
            <p>Escreva isso numa folha e deixe cada um com uma cópia. A maior parte das brigas vem de regra que ficou só na conversa.</p>

            <h2>Comissão quando o cliente tem plano mensal</h2>
            <p>
                Se o cliente paga R$ 120 por mês e vem 4 vezes, cada corte vale R$ 30 para efeito de comissão, e não os R$ 50
                da tabela. Com 40%, o barbeiro recebe R$ 12 por atendimento. Combine isso antes de lançar o plano, senão a
                equipe sente que perdeu dinheiro. O passo a passo está em{" "}
                <Link href="/guia/plano-mensal-para-barbearia">como montar um plano mensal para barbearia</Link>.
            </p>

            <h2>E a parte legal?</h2>
            <p>
                A Lei do Salão Parceiro (Lei 13.352/2016) permite que o salão ou a barbearia divida o valor do serviço com
                profissionais parceiros, com contrato por escrito. Há regras sobre o contrato e sobre os impostos de cada
                parte. Antes de fechar com a equipe, converse com o seu contador.
            </p>

            <h2>Como registrar sem planilha</h2>
            <p>
                O que dá problema no acerto quase nunca é a conta, é o registro: quem atendeu, qual serviço e quanto entrou.
                Anote na hora, não no fim do dia. Num{" "}
                <Link href="/barbearia">sistema de agenda para barbearia</Link>, cada atendimento concluído já grava a comissão
                de quem atendeu, e cada profissional vê os próprios ganhos sem ver o faturamento da casa.
            </p>
        </Article>
    )
}
