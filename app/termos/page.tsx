import Legal from "@/components/Legal";

export const metadata = {
  title: "Termos de Uso — Postador Automático",
  description: "Termos de uso do Postador Automático, ferramenta pessoal de agendamento e publicação em Páginas do Facebook.",
};

export default function Termos() {
  return (
    <Legal title="Termos de Uso" sub="As regras de uso do Postador Automático.">
      <div className="card">
        <h2>1. O serviço</h2>
        <p>
          O <strong>Postador Automático</strong> é uma ferramenta pessoal que permite ao dono de Páginas do
          Facebook agendar e publicar conteúdo nas suas próprias Páginas pela API oficial da Meta, usando o
          aplicativo <strong>“Postador Marcos”</strong>. O serviço inclui o painel de agendamento, a fila de
          publicações, o robô que publica nos horários programados e as ferramentas auxiliares (comentários
          programados, grades de horários, encurtador de links e link na bio).
        </p>
      </div>

      <div className="card">
        <h2>2. Uso pessoal e conta</h2>
        <ul>
          <li>A ferramenta é de <strong>uso pessoal</strong> do titular das Páginas conectadas.</li>
          <li>O acesso ao painel é protegido por uma senha pessoal. Você é responsável por mantê-la em sigilo.</li>
          <li>Você só pode conectar Páginas que administra e contas que lhe pertencem ou para as quais tem autorização.</li>
        </ul>
      </div>

      <div className="card">
        <h2>3. Conteúdo publicado</h2>
        <ul>
          <li>Todo o conteúdo agendado e publicado (textos, imagens, vídeos, links e comentários) é de <strong>sua inteira responsabilidade</strong>.</li>
          <li>Você deve respeitar as políticas do Facebook e da Meta, os direitos autorais e a legislação vigente. Conteúdo que viole essas regras pode ser recusado ou removido pela própria Meta, sem qualquer responsabilidade do Postador Automático.</li>
          <li>As publicações são executadas automaticamente nos horários que você programar; confira textos, páginas de destino e horários antes de agendar.</li>
        </ul>
      </div>

      <div className="card">
        <h2>4. Tokens e acesso à Meta</h2>
        <p>
          Para publicar, a ferramenta usa os tokens de acesso gerados pela API oficial da Meta quando você
          conecta suas Páginas. Os tokens têm validade definida pela Meta (em geral, cerca de 60 dias) e podem
          ser revogados por você a qualquer momento nas configurações do Facebook ou desconectando as Páginas
          no painel. Com o token expirado ou revogado, as publicações param até uma nova conexão.
        </p>
      </div>

      <div className="card">
        <h2>5. Disponibilidade e limitações</h2>
        <p>
          O serviço é fornecido “como está”, sem garantia de disponibilidade contínua. Publicações dependem de
          serviços de terceiros (Meta/Facebook e hospedagem) e podem falhar ou atrasar por motivos fora do
          nosso controle; as falhas ficam registradas na Fila de Posts do painel. Na máxima extensão permitida
          por lei, não respondemos por perdas decorrentes de publicações não realizadas, atrasadas ou removidas
          pela Meta.
        </p>
      </div>

      <div className="card">
        <h2>6. Encerramento e exclusão</h2>
        <p>
          Você pode parar de usar a ferramenta a qualquer momento, desconectando suas Páginas em Contas
          Conectadas, e pedir a exclusão completa dos seus dados conforme a página{" "}
          <a href="/exclusao-de-dados">Exclusão de Dados</a> e a nossa{" "}
          <a href="/privacidade">Política de Privacidade</a>.
        </p>
      </div>

      <div className="card">
        <h2>7. Alterações destes termos</h2>
        <p>
          Estes termos podem ser atualizados para refletir mudanças na ferramenta ou em exigências das
          plataformas. A versão vigente é sempre a publicada nesta página, com a data de atualização no rodapé.
          Dúvidas: <a href="mailto:marcosvkpk@gmail.com">marcosvkpk@gmail.com</a>.
        </p>
      </div>
    </Legal>
  );
}
