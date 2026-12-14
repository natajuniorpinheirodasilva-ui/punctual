import Link from "next/link"
import Article, { guideMetadata } from "@/components/landing/Article"

const slug = "como-diminuir-faltas"
export const generateMetadata = () => guideMetadata(slug)

export default function Page() {
    return (
        <Article slug={slug} next={["mensagem-de-lembrete-whatsapp", "link-de-agendamento-instagram-whatsapp", "comissao-de-barbeiro"]}>
            <h2>Primeiro: quanto as faltas custam</h2>
            <p>
                A conta é simples: faltas por semana × 4,3 semanas × preço médio do atendimento. Uma barbearia com 3 faltas
                por semana e corte de R$ 50 perde cerca de R$ 645 por mês, ou mais de R$ 7.700 por ano. E o aluguel, a luz e
                o tempo parado não diminuem quando o cliente não vem.
            </p>

            <h2>1. Lembre o cliente na véspera</h2>
            <p>
                Muita falta é esquecimento, não descaso. Uma mensagem no WhatsApp um dia antes, com o dia, o horário e o
                serviço, já ajuda. Temos <Link href="/guia/mensagem-de-lembrete-whatsapp">modelos de mensagem prontos</Link> para
                copiar. Mandar na véspera dá tempo de o cliente avisar se não puder ir e de você
                encaixar outra pessoa.
            </p>

            <h2>2. Facilite remarcar</h2>
            <p>
                Quem precisa desmarcar e tem que ligar ou esperar resposta muitas vezes simplesmente não aparece. Um link
                para remarcar ou cancelar sozinho transforma a falta em um horário livre que outro cliente pode pegar.
            </p>

            <h2>3. Deixe o cliente marcar sozinho</h2>
            <p>
                Quando o próprio cliente escolhe o dia e o horário, ele marca algo que cabe na rotina dele, e falta menos do
                que quando aceita o &quot;único horário que sobrou&quot; numa conversa corrida pelo WhatsApp. Veja{" "}
                <Link href="/guia/link-de-agendamento-instagram-whatsapp">onde colocar o link de agendamento</Link>.
            </p>

            <h2>4. Confirme os dados na hora de marcar</h2>
            <p>
                Nome e WhatsApp certos são o que permite mandar o lembrete. Peça sempre o número no agendamento e confira
                antes de confirmar.
            </p>

            <h2>5. Anote quem falta</h2>
            <p>
                Marque na agenda quando o cliente faltou. Com o histórico, você sabe com quem vale a pena confirmar duas
                vezes, pedir um sinal ou evitar os horários mais disputados.
            </p>

            <h2>6. Tenha uma regra clara e avise antes</h2>
            <p>
                Uma regra simples, como &quot;cancelamentos até 2 horas antes&quot;, avisada no momento do agendamento, ajuda o
                cliente a levar o horário a sério. O importante é ser claro e aplicar igual para todos.
            </p>

            <h2>7. Encaixe quem está esperando</h2>
            <p>
                Mesmo com tudo isso, alguém vai faltar. Ter uma lista de clientes que querem um horário mais cedo ajuda a
                preencher a cadeira quando alguém desmarca em cima da hora.
            </p>
        </Article>
    )
}
