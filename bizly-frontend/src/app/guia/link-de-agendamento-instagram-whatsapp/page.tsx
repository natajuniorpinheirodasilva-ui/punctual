import Link from "next/link"
import Article, { guideMetadata } from "@/components/landing/Article"

const slug = "link-de-agendamento-instagram-whatsapp"
export const generateMetadata = () => guideMetadata(slug)

export default function Page() {
    return (
        <Article slug={slug} next={["mensagem-de-lembrete-whatsapp", "como-diminuir-faltas", "plano-mensal-para-barbearia"]}>
            <h2>O que é um link de agendamento</h2>
            <p>
                É uma página sua na internet onde o cliente vê os serviços, os preços e os horários livres, e marca sozinho.
                Ele não precisa esperar resposta, e você não precisa parar o atendimento para responder &quot;tem horário
                hoje?&quot;. O link só funciona se o cliente encontrar ele na hora em que pensa em marcar, então coloque em todos
                os lugares abaixo.
            </p>

            <h2>Na bio do Instagram</h2>
            <ol>
                <li>Abra o seu perfil e toque em &quot;Editar perfil&quot;.</li>
                <li>Toque em &quot;Links&quot; e depois em &quot;Adicionar link externo&quot;.</li>
                <li>Cole o link e escreva um título curto, como &quot;Marque seu horário&quot;.</li>
                <li>Na bio, diga o que fazer: &quot;Agende pelo link aqui embaixo&quot;.</li>
            </ol>
            <p>
                Nos stories, use a figurinha de link e deixe um destaque fixo chamado &quot;Agendar&quot;. Nas respostas de direct,
                mande o link em vez de listar horários.
            </p>

            <h2>No WhatsApp Business</h2>
            <ul>
                <li>Coloque o link no campo de site do perfil comercial.</li>
                <li>Crie uma mensagem de saudação: &quot;Oi! Para marcar, é só escolher o horário aqui: [seu link]&quot;.</li>
                <li>Crie uma mensagem de ausência com o mesmo link, para quem escreve à noite.</li>
                <li>Salve uma resposta rápida, por exemplo /agendar, para responder com um toque.</li>
            </ul>

            <h2>No Perfil da Empresa no Google</h2>
            <p>
                Quando alguém procura &quot;barbearia perto de mim&quot;, o que aparece é o seu perfil no Google, e não o seu site. Crie
                ou reivindique o perfil, que é grátis, confira endereço, telefone e horário, e coloque o link de agendamento
                nos dados de contato. Peça avaliação aos clientes que saem satisfeitos.
            </p>

            <h2>No balcão e na vitrine</h2>
            <p>
                Imprima um QR code do link e deixe no espelho, no caixa e na porta. Quem passa com a loja fechada consegue
                marcar ali mesmo. E quem acabou de ser atendido já deixa o próximo horário marcado.
            </p>

            <h2>O que a página precisa ter</h2>
            <ul>
                <li>Serviços com preço e duração, para não vir pergunta depois.</li>
                <li>Só os horários que estão livres de verdade.</li>
                <li>A opção de escolher o profissional.</li>
                <li>Poucos campos: nome e WhatsApp bastam.</li>
                <li>Um jeito de remarcar ou cancelar sem precisar falar com você.</li>
            </ul>
            <p>
                No Punctual, essa página fica pronta quando você cadastra os serviços e o horário de funcionamento, e o QR code
                já sai pronto para imprimir. O <Link href="/precos">plano Grátis</Link> inclui o link com 100 agendamentos por
                mês. Veja como fica para <Link href="/barbearia">barbearia</Link>, <Link href="/salao">salão</Link>,{" "}
                <Link href="/manicure">manicure</Link> e <Link href="/estetica">estética</Link>.
            </p>
        </Article>
    )
}
