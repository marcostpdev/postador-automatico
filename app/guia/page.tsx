export default function Guia() {
  return (
    <div>
      <h1>Guia passo a passo — API oficial da Meta</h1>
      <p className="sub">Faça isto uma única vez para conectar suas Páginas. É o caminho oficial, sem pagar mensalidade a terceiros.</p>
      <div className="card"><h2>Passo 1 · Criar o app da Meta</h2>
        <ol>
          <li>Entre em <strong>developers.facebook.com</strong> com a sua conta do Facebook e clique em <strong>Meus apps → Criar app</strong>.</li>
          <li>Escolha o tipo <strong>Empresa</strong> (Business) e dê um nome, ex.: “Meu Postador”.</li>
          <li>No painel do app, vá em <strong>Configurações → Básico</strong>: copie o <strong>ID do app</strong> e a <strong>Chave secreta</strong>.</li>
          <li>Cole os dois em <a href="/configuracoes">Configurações</a> aqui do painel e salve — o painel valida na hora.</li>
        </ol></div>
      <div className="card"><h2>Passo 2 · Gerar o token de usuário</h2>
        <ol>
          <li>No site da Meta, abra o <strong>Graph API Explorer</strong> (Ferramentas).</li>
          <li>Selecione o seu app e clique em <strong>Gerar token de acesso</strong>.</li>
          <li>Adicione as permissões: <span className="mono">pages_show_list, pages_read_engagement, pages_manage_posts, pages_manage_engagement</span> (e <span className="mono">pages_messaging</span> se for usar mensagens).</li>
          <li>Copie o token gerado.</li>
        </ol></div>
      <div className="card"><h2>Passo 3 · Importar suas Páginas</h2>
        <ol>
          <li>Vá em <a href="/contas">Contas Conectadas</a>, dê um nome à conta e cole o token.</li>
          <li>Clique em <strong>Importar Páginas da conta</strong> — todas as suas Páginas entram de uma vez, e o painel troca o token por um de longa duração (~60 dias) automaticamente.</li>
          <li>Pronto: é só <a href="/agendar">agendar posts</a>. O robô publica sozinho a cada 5 minutos.</li>
        </ol></div>
      <div className="card"><h2>Observações honestas</h2>
        <ul>
          <li>Enquanto o app estiver em <strong>modo de desenvolvimento</strong>, ele só funciona para você e pessoas com função no app — o que basta para uso pessoal. Para valer para qualquer conta, o app precisa passar pela revisão da Meta.</li>
          <li>O token de longa duração dura ~60 dias; quando expirar, gere um token novo e importe de novo (as Páginas e a fila não se perdem).</li>
          <li>Posts de Story e Reels têm limitações próprias da API da Meta; o painel publica no melhor esforço e registra o erro na Fila quando a Meta recusa.</li>
        </ul></div>
    </div>
  );
}
