import Legal from "@/components/Legal";

export const metadata = {
  title: "Política de Privacidade — Postador Automático",
  description: "Como o Postador Automático trata os dados das suas Páginas do Facebook.",
};

export default function Privacidade() {
  return (
    <Legal title="Política de Privacidade" sub="Como o Postador Automático trata os seus dados.">
      <div className="card">
        <h2>O que é o Postador Automático</h2>
        <p>
          O <strong>Postador Automático</strong> é uma ferramenta pessoal de agendamento e publicação de
          conteúdo nas Páginas do Facebook do próprio usuário, operada pelo aplicativo
          <strong> “Postador Marcos”</strong> na plataforma Meta for Developers. Ele existe para uma única
          finalidade: permitir que o dono das Páginas programe e publique posts nas suas próprias Páginas
          pela API oficial da Meta, sem depender de serviços pagos de terceiros.
        </p>
      </div>

      <div className="card">
        <h2>Dados que tratamos</h2>
        <ul>
          <li><strong>Tokens de acesso às Páginas do Facebook</strong>, gerados pela API oficial da Meta quando você conecta suas Páginas. Eles ficam guardados no banco de dados do próprio painel, para que o robô de publicação consiga postar em seu nome.</li>
          <li><strong>Identificadores das Páginas conectadas</strong> (ID, nome e categoria da Página).</li>
          <li><strong>Conteúdo das publicações</strong>: textos e legendas, comentários programados (primeiro e segundo comentário), links e as mídias (imagens e vídeos) que você envia para os posts.</li>
          <li><strong>Dados operacionais</strong>: horários de agendamento, status das publicações (agendado, publicado, falha), grades de horários e registros de execução do robô.</li>
        </ul>
      </div>

      <div className="card">
        <h2>Para que usamos esses dados</h2>
        <p>
          Exclusivamente para fazer a ferramenta funcionar: agendar e publicar nas <strong>suas próprias
          Páginas</strong>, postar os comentários programados, executar republicações e exclusões que você
          configurou e mostrar o histórico no seu painel. Não usamos os dados para publicidade, não criamos
          perfis de comportamento e não tomamos nenhuma decisão automatizada sobre você.
        </p>
      </div>

      <div className="card">
        <h2>Compartilhamento</h2>
        <p>
          <strong>Nenhum dado é vendido ou compartilhado com terceiros para fins deles.</strong> A única
          comunicação externa é com a <strong>Meta/Facebook</strong> (Graph API), para executar as
          publicações que você autorizou, além da infraestrutura de hospedagem do próprio painel (banco de
          dados e armazenamento de arquivos), onde os dados ficam guardados para você.
        </p>
      </div>

      <div className="card">
        <h2>Por quanto tempo guardamos</h2>
        <p>
          Os dados ficam guardados <strong>enquanto as suas Páginas estiverem conectadas</strong> ao painel.
          Ao desconectar uma Página ou conta em <strong>Contas Conectadas</strong>, o token dela é removido.
          Você também pode pedir a exclusão completa a qualquer momento — veja a página{" "}
          <a href="/exclusao-de-dados">Exclusão de Dados</a>.
        </p>
      </div>

      <div className="card">
        <h2>Segurança</h2>
        <p>
          O acesso ao painel é protegido por senha pessoal e toda a comunicação é feita por conexão segura
          (HTTPS). Os tokens são usados apenas nas chamadas oficiais à API da Meta.
        </p>
      </div>

      <div className="card">
        <h2>Seus direitos e contato</h2>
        <p>
          Você pode pedir, a qualquer momento, o acesso, a correção ou a eliminação dos seus dados tratados
          pelo Postador Automático. Para isso, escreva para{" "}
          <a href="mailto:marcosvkpk@gmail.com">marcosvkpk@gmail.com</a>.
        </p>
      </div>
    </Legal>
  );
}
