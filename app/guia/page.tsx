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
      <div className="card"><h2>Passo 2 · Preparar o botão “Adicionar conta” (Login do Facebook)</h2>
        <p>Com este passo feito uma única vez, conectar um perfil vira só clicar no botão, entrar no Facebook e aceitar as permissões — igual ao SocialSuite, sem colar token.</p>
        <ol>
          <li>No painel do seu app em <strong>developers.facebook.com</strong>, procure <strong>Adicionar produto</strong> e adicione o <strong>Login do Facebook</strong>.</li>
          <li>Abra <strong>Login do Facebook → Configurações</strong>.</li>
          <li>No campo <strong>URIs de redirecionamento OAuth válidas</strong>, cole exatamente este endereço:<br />
            <span className="mono">https://postador-automatico-nu.vercel.app/api/accounts/oauth/callback</span></li>
          <li>Clique em <strong>Salvar alterações</strong>.</li>
        </ol></div>
      <div className="card"><h2>Passo 3 · Conectar suas contas e Páginas</h2>
        <ol>
          <li>Vá em <a href="/contas">Contas Conectadas</a> e clique em <strong>Adicionar conta com Facebook</strong>.</li>
          <li>Entre com o perfil do Facebook que administra as Páginas e <strong>aceite as permissões</strong> pedidas (<span className="mono">pages_show_list, pages_read_engagement, pages_manage_posts, pages_manage_engagement</span>).</li>
          <li>Pronto: as Páginas daquele perfil entram automaticamente, e o painel guarda um token de longa duração (~60 dias).</li>
          <li>Quer mais perfis? Clique em <strong>Adicionar outra conta com Facebook</strong> e entre com o outro perfil — sem limite de contas nem de Páginas. Assim o seu perfil principal pode ficar parado enquanto um perfil secundário publica.</li>
          <li>Conectar o mesmo perfil de novo só atualiza os tokens dele; uma Página administrada por dois perfis aparece uma vez só, com o token mais recente.</li>
          <li>Para desconectar um perfil, use <strong>Remover conta</strong> no cartão dele em Contas Conectadas — só as Páginas daquele perfil saem do painel (os posts já publicados no Facebook não são apagados).</li>
        </ol></div>
      <div className="card"><h2>Alternativa manual · Importar com token (sem o botão)</h2>
        <ol>
          <li>No site da Meta, abra o <strong>Graph API Explorer</strong> (Ferramentas).</li>
          <li>Selecione o seu app e clique em <strong>Gerar token de acesso</strong>.</li>
          <li>Adicione as permissões: <span className="mono">pages_show_list, pages_read_engagement, pages_manage_posts, pages_manage_engagement</span> (e <span className="mono">pages_messaging</span> se for usar mensagens).</li>
          <li>Copie o token, cole em <a href="/contas">Contas Conectadas</a> → <strong>Importar Páginas da conta (com token)</strong> e clique em importar — o painel troca o token por um de longa duração (~60 dias) automaticamente.</li>
        </ol></div>
      <div className="card"><h2>Observações honestas</h2>
        <ul>
          <li>Enquanto o app estiver em <strong>modo de desenvolvimento</strong>, ele só funciona para você e pessoas com função no app — o que basta para uso pessoal. Para valer para qualquer conta, o app precisa passar pela revisão da Meta.</li>
          <li>O token de longa duração dura ~60 dias; quando expirar, conecte o perfil de novo pelo botão (ou gere um token novo e importe) — as Páginas e a fila não se perdem.</li>
          <li>Posts de Story e Reels têm limitações próprias da API da Meta; o painel publica no melhor esforço e registra o erro na Fila quando a Meta recusa.</li>
        </ul></div>
    </div>
  );
}
