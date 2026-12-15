import Link from "next/link"
import Article, { guideMetadata } from "@/components/landing/Article"

const slug = "como-escolher-sistema-para-barbearia"
export const generateMetadata = () => guideMetadata(slug)

export default function Page() {
    return (
        <Article slug={slug} next={["como-diminuir-faltas", "comissao-de-barbeiro", "link-de-agendamento-instagram-whatsapp"]}>
            <p>
                Este guia é do Punctual, que vende um sistema desses. Por isso ele não traz uma lista de &quot;melhores&quot;: traz o que
                conferir em qualquer um, inclusive no nosso, e diz quando não somos a escolha certa.
            </p>

            <h2>Comece pelo problema, não pela lista de recursos</h2>
            <p>Escreva o que mais custa dinheiro ou tempo hoje. Quase sempre é uma destas quatro coisas:</p>
            <ul>
                <li><strong>Cliente que falta:</strong> o que resolve é lembrete e remarcação fácil.</li>
                <li><strong>Mensagem o dia inteiro:</strong> o que resolve é o cliente marcar sozinho por um link.</li>
                <li><strong>Briga na comissão:</strong> o que resolve é registrar cada atendimento na hora.</li>
                <li><strong>Pouco cliente novo:</strong> agenda não resolve sozinha. Aplicativos com vitrine, onde o público procura barbearias, ajudam mais.</li>
            </ul>

            <h2>Faça a conta com a equipe que você vai ter</h2>
            <p>
                Há dois jeitos comuns de cobrar: por profissional ou um preço fixo por faixa de tamanho. Um exemplo com valores
                inventados, só para mostrar a diferença: a R$ 40 por profissional, uma pessoa paga R$ 40, três pagam R$ 120 e cinco
                pagam R$ 200. Num plano fixo de R$ 100 para até cinco, quem está sozinho paga mais caro e quem tem cinco paga a metade.
            </p>
            <p>Some também o que fica fora do preço anunciado:</p>
            <ul>
                <li>taxa de adesão ou de treinamento;</li>
                <li>mensagens cobradas à parte;</li>
                <li>porcentagem sobre pagamentos ou sobre clientes novos;</li>
                <li>multa ou fidelidade para sair.</li>
            </ul>

            <h2>O que testar em uma semana</h2>
            <ol>
                <li><strong>Marque um horário como cliente</strong>, no seu celular. Se pedir aplicativo ou senha, parte dos clientes vai desistir.</li>
                <li><strong>Tente marcar dois clientes no mesmo horário.</strong> O sistema tem que recusar.</li>
                <li><strong>Remarque e cancele</strong> pelo lado do cliente.</li>
                <li><strong>Veja o que o barbeiro enxerga.</strong> Ele deve ver a própria agenda, não o faturamento da casa.</li>
                <li><strong>Feche um dia de verdade:</strong> serviços, produtos, despesas e comissão batem com o caderno?</li>
                <li><strong>Use no pior momento:</strong> sábado cheio, com pressa, no celular.</li>
            </ol>

            <h2>Perguntas para fazer antes de assinar</h2>
            <ul>
                <li>Se eu parar de pagar, perco a agenda e os clientes?</li>
                <li>Consigo baixar a minha lista de clientes?</li>
                <li>O lembrete sai sozinho ou alguém precisa tocar para enviar?</li>
                <li>Quem responde quando der problema, e por onde?</li>
            </ul>

            <h2>Quando o caderno ainda resolve</h2>
            <p>
                Se você atende sozinho, tem poucos clientes por dia e quase ninguém falta, o caderno funciona. Vale mudar quando você
                perde horário por mensagem não respondida, quando as faltas pesam ou quando entra mais alguém para atender.
            </p>

            <h2>Onde o Punctual se encaixa, e onde não</h2>
            <p>
                Ele foi feito para negócio pequeno, de uma a quinze pessoas: link para o cliente marcar, agenda da equipe, caixa e
                comissão, com <Link href="/precos">preço fixo por mês</Link> e um <Link href="/agenda-gratis">plano grátis</Link> para quem atende sozinho.
            </p>
            <p>Procure outro se você precisa de:</p>
            <ul>
                <li>uma vitrine onde clientes novos procuram barbearias;</li>
                <li>lembrete enviado sem ninguém tocar: no Punctual, você toca e o WhatsApp abre com a mensagem pronta;</li>
                <li>emissão de nota fiscal;</li>
                <li>várias unidades na mesma conta ou mais de quinze profissionais.</li>
            </ul>
        </Article>
    )
}
