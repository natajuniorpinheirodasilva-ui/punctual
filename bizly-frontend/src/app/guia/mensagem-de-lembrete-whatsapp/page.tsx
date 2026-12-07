import type { Metadata } from "next"
import Article from "@/components/landing/Article"

const path = "/guia/mensagem-de-lembrete-whatsapp"
const title = "Mensagem de lembrete de horário para WhatsApp: modelos prontos"
const description = "Modelos de mensagem para lembrar clientes do horário marcado, confirmar presença e remarcar, para barbearia, salão, manicure e estética."

export const metadata: Metadata = {
    title: { absolute: title },
    description,
    alternates: { canonical: path },
    openGraph: { title, description, type: "article" },
}

// one template, shown as a quotable block
function Template({ children }: { children: string }) {
    return <blockquote className="mt-4 whitespace-pre-line rounded-xl border-l-4 border-primary bg-surface p-4 leading-relaxed">{children}</blockquote>
}

export default function Page() {
    return (
        <Article path={path} title={title} description={description} published="2026-12-07">
            <h2>O que um bom lembrete precisa ter</h2>
            <ul>
                <li>O nome do cliente, para não parecer mensagem em massa.</li>
                <li>Dia, horário e o nome do seu negócio.</li>
                <li>O serviço e, se tiver equipe, com quem.</li>
                <li>Um jeito fácil de remarcar ou cancelar.</li>
            </ul>
            <p>Mande na véspera: dá tempo de o cliente se organizar e de você ocupar o horário se ele não puder ir.</p>

            <h2>Lembrete na véspera</h2>
            <Template>{"Oi, Lucas! Passando para lembrar do seu horário amanhã (quarta, 9/12) às 14:00 na Barbearia Navalha: corte + barba com Rafael. Se precisar remarcar ou cancelar, é só me avisar por aqui."}</Template>

            <h2>Lembrete pedindo confirmação</h2>
            <Template>{"Oi, Ana! Seu horário de escova está marcado para amanhã às 10:30. Pode me confirmar com um \"ok\"? Se não puder vir, me avisa que eu passo a vaga para outra cliente."}</Template>

            <h2>Lembrete no mesmo dia</h2>
            <Template>{"Bom dia, Carla! Te espero hoje às 16:00 para as unhas. Qualquer imprevisto, me avisa por aqui."}</Template>

            <h2>Quando o cliente faltou</h2>
            <Template>{"Oi, Pedro! Senti sua falta hoje às 15:00. Aconteceu alguma coisa? Se quiser, já te mando os próximos horários livres."}</Template>

            <h2>Para estética e procedimentos longos</h2>
            <Template>{"Olá, Fernanda! Lembrando da sua sessão de limpeza de pele amanhã às 9:00 (duração de 1h30). Chegue uns 10 minutos antes. Se precisar remarcar, me avise até hoje à noite."}</Template>

            <h2>Dica: não precisa digitar um por um</h2>
            <p>
                Copiar e colar dezenas de mensagens toma tempo. Num sistema de agendamento, a lista de lembretes do dia
                seguinte já sai pronta, com nome, horário e o link para o cliente remarcar sozinho.
            </p>
        </Article>
    )
}
