import Legal from "@/components/Legal";

export const metadata = {
  title: "Exclusão de Dados — Postador Automático",
  description: "Como remover suas Páginas, tokens e todos os seus dados do Postador Automático.",
};

export default function ExclusaoDeDados() {
  return (
    <Legal title="Exclusão de Dados" sub="Como remover suas Páginas, seus tokens e todos os seus dados do Postador Automático.">
      <div className="card">
        <h2>Opção 1 · Remover pelo painel (imediato)</h2>
        <ol>
          <li>Entre no painel do <strong>Postador Automático</strong> com a sua senha.</li>
          <li>Abra <strong>Contas Conectadas</strong>.</li>
          <li>Desconecte ou remova a conta e as Páginas que não quer mais usar.</li>
        </ol>
        <p>
          Ao fazer isso, os <strong>tokens de acesso daquelas Páginas são apagados</strong> do painel e a
          ferramenta deixa de conseguir publicar nelas. Você também pode revogar o acesso direto no Facebook,
          em <strong>Configurações e privacidade → Configurações → Apps e sites</strong>, removendo o app
          “Postador Marcos”.
        </p>
      </div>

      <div className="card">
        <h2>Opção 2 · Exclusão completa (por e-mail)</h2>
        <p>
          Para apagar <strong>todos</strong> os seus dados do Postador Automático — tokens, dados das Páginas
          conectadas, posts agendados e histórico de publicações, regras de automação e mídias armazenadas —
          envie um e-mail para <a href="mailto:marcosvkpk@gmail.com">marcosvkpk@gmail.com</a> com:
        </p>
        <ul>
          <li>Assunto: <strong>“Exclusão de dados — Postador Automático”</strong>;</li>
          <li>O nome da conta do Facebook usada para conectar as Páginas (e, se souber, os nomes das Páginas).</li>
        </ul>
        <p>
          O pedido é atendido em até <strong>30 dias</strong>, e você recebe a confirmação da exclusão por
          e-mail quando ela for concluída.
        </p>
      </div>

      <div className="card">
        <h2>O que é excluído</h2>
        <ul>
          <li>Tokens de acesso às Páginas e dados das contas conectadas;</li>
          <li>Identificadores e configurações das Páginas (incluindo grades de horários e conjuntos);</li>
          <li>Posts agendados, histórico de publicações e comentários programados;</li>
          <li>Mídias (imagens e vídeos) enviadas e guardadas para as publicações;</li>
          <li>Regras da Central de Respostas, links encurtados e página de link na bio.</li>
        </ul>
        <p>
          Atenção: a exclusão apaga os dados guardados <strong>no Postador Automático</strong>. Posts que já
          foram publicados no Facebook continuam na sua Página — para removê-los, apague as publicações
          diretamente no Facebook.
        </p>
      </div>
    </Legal>
  );
}
