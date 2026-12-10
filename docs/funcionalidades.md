# Publix — Especificação funcional

Documento de referência do **Publix**, meu painel pessoal de agendamento e
publicação em Páginas do Facebook. Aqui ficam registradas as telas, os campos
e os comportamentos que o sistema implementa, para eu conseguir evoluir o
projeto sem perder o que já foi definido.

Decisões de produto que valem para o painel inteiro:

- **Tudo liberado**: sem cadeados, sem limites artificiais de fila, páginas ou
  funções — o Publix é de uso pessoal.
- Cores: roxo/violeta como cor primária; verde = sucesso/ativo/publicado;
  âmbar = agendado; vermelho = excluir/falhas.
- Textos da interface em português (pt-BR).

## Estrutura geral

Menu lateral organizado em grupos, nesta ordem:

- **PRINCIPAL** — Dashboard, Caixa de Entrada
- **PUBLICAÇÕES** — Agendar Post, Fila de Posts, Calendário, Insights
- **GERENCIAR** — Contas Conectadas, Páginas, Central de Respostas,
  Encurtador de Links, Link na Bio
- **SISTEMA** — Guia da API Meta, Configurações (onde fica também o bloco do
  robô publicador)

## Dashboard

Cartões em grade: "POSTS NA FILA", "TAXA DE SUCESSO" (%), "PÁGINAS
CONECTADAS", "FALHAS RECENTES", "DMS AUTOMÁTICAS", "RESPOSTAS AUTOMÁTICAS".
Abaixo, gráfico "Atividade recente — 7 dias antes e depois" com séries
Publicados (verde) e Agendados (roxo). Clicar num cartão abre a tela
correspondente.

## Agendar Post (tela principal)

Abas: "Post Único", "Em Lote", "Via CSV", "Compartilhar".
Layout: formulário à esquerda + "Preview da Publicação" à direita (miniatura
da página, selo do formato, prévia em tempo real da legenda e das mídias;
vazio: "Nenhuma mídia selecionada"). No celular, tudo vira uma coluna só.

### Seletor de páginas (usado pelas abas)

Modal "Selecionar Páginas (selecionadas/total)", com busca "Buscar página ou
conjunto por nome...", links "Selecionar Filtradas (N)" e "Limpar (N)", seção
CONJUNTOS com chips ("Nome — Em ordem (K)") e a lista de páginas com
checkbox, ícone do Facebook e "via <conta>".

**Ordem de postagem numerada:** cada página selecionada mostra um círculo
roxo com um número — a ordem em que eu cliquei. A página nº 1 é a primeira a
postar, a nº 2 a segunda, e assim por diante. Desselecionar renumera as
demais sem buracos. Essa ordem é respeitada de ponta a ponta: criação dos
posts, escalonamento do intervalo entre páginas e publicação pelo robô.

### Post Único — campos NA ORDEM

1. "ONDE VOCÊ QUER PUBLICAR?" — o seletor de páginas acima; o rótulo mostra
   "N página(s) selecionada(s)".
2. "FORMATO" — select com "Post de Feed Normal" (padrão), Reels e Story.
3. "COMPARTILHAR LINK" — campo de link (apenas Facebook).
4. "MÍDIA" — área tracejada "Clique ou arraste", com ícone em círculo;
   aceita 1–10 arquivos de até 60 MB (imagens jpg, jpeg, png, webp, gif,
   avif, bmp, svg; vídeos mp4, m4v, mov, webm), da galeria do celular, por
   clique/arrastar ou por URL. Ao adicionar: miniaturas visíveis, com opção
   de remover cada item.
5. "LEGENDA DO POST" — textarea "Digite a legenda do seu post...", botão
   "Expandir (Ver Tudo)", barra com Emoji, Spintax, {Nome} e contador de
   caracteres. Suporte a {nome}, {primeiro_nome} e spintax [Olá|Oi].
6. Toggle "Manter legenda e comentário" — ligado: a legenda e o 1º
   comentário continuam preenchidos após publicar/agendar.
7. "Primeiro Comentário (Opcional)" — textarea + emoji + opção de anexar
   imagem ao comentário.
8. "Segundo Comentário (Opcional)" — textarea e atraso em relação ao post:
   15 minutos, 30 minutos, 1 hora (padrão), 2 horas, 3 horas, 6 horas,
   12 horas, 24 horas, 2 dias, 7 dias.
9. Painel "Opções do post":
   - "DATA E HORA" — datetime-local; checkbox "Usar Grade de Horários" (some
     a data; usa o próximo horário da grade da página).
   - "Intervalo entre páginas" — na hora exata (todas juntas) ou 1, 3, 5, 10,
     15, 30 minutos entre uma página e outra, seguindo a ordem numerada.
   - "AGENDAR EXCLUSÃO DO POST?" — toggle; select: Não apagar
     automaticamente, Após 1 dia, 3 dias, 7 dias, 8 dias, 10 dias, 15 dias,
     30 dias, Definir data e hora exata (abre picker).
   - "PUBLICAR DE NOVO" — toggle; ligado: linhas de republicação (1ª no
     horário do post; "+ Adicionar horário" com intervalo de 15 min a 7 dias
     e apagar por publicação: Não apagar, 15 min depois, 30 min, 40 min,
     1 h depois (padrão), 2 h, 3 h, 6 h, 12 h, 1 dia, 2 dias, 3 dias, 7 dias
     depois; "Tirar este horário"); "Repetir N vezes a cada X" (N 2–20) +
     "Preencher"; linha do tempo textual (publica/apaga); resumo
     "N publicações × M páginas = T posts na Fila".
10. Rodapé: "Limpar tudo", "Publicar Agora", "Agendar Post" (Agendar
    desabilitado sem data/hora válida). "Publicar Agora" publica de verdade
    na mesma requisição, seguindo a ordem numerada.
- Botões "Modelos" e "Salvar modelo" (modelos de legenda/comentário salvos
  por mim).

### Em Lote

"Adicionar Mídia (Foto ou Vídeo)" — área "Arraste ou clique para escolher";
cada arquivo vira um post na lista "OS POSTS — N itens" (legenda editável por
item, páginas destino e agendamento em sequência/grade).

### Via CSV

Importação de planilha CSV: upload do arquivo + instruções do formato +
resultado da importação.

### Compartilhar

"Apenas Facebook". "Configurações Globais": "Intervalo entre páginas".
Lista de links: "Link #N" com "LINK PARA COMPARTILHAR" ("Cole o link do
post..."), "LEGENDA", "DATA E HORA", "AGENDAR EXCLUSÃO" e "PUBLICAR DE NOVO"
(toggle). "+ Adicionar Link". Rodapé: "Publicar Agora", "Agendar Todos (N)".

## Grade de Horários (em Contas Conectadas, botão "Horários" por página)

Modal "Grades de Horários — <página>": lista de grades, "+ Nova Grade". Nova
Grade: "Nome:" ("Ex: Grade de Reels"), "Fuso Horário:" (Brasília (padrão),
Manaus, Portugal (Lisboa), Londres, Espanha (Madrid), Nova York, Los
Angeles, Argentina, Colômbia, México), "Adição Rápida:" (hora + "Adicionar a
Todos"), 7 blocos Domingo–Sábado com "+" para adicionar horários e chips
removíveis. Salvar grade por página.

## Fila de Posts

Abas "Agendados", "Publicados", "Falhas". Filtros: "Todas as Páginas", tipo
Todos/Feed/Reels/Stories, "Selecionar todos", alternância grade/lista, ações
em massa "Reagendar (N)" e "Apagar (N)". Cartão (grade): ícone Facebook, selo
"N páginas", formato, status (Agendado âmbar / Publicando azul / Publicado
verde / Falha vermelho), imagem da mídia, legenda truncada com indicador se
houver 1º comentário, data/hora do post, "Criado em", botões "Ver", "Editar
lote", "Excluir lote" e, depois de publicado, "Ver no Facebook". Modal "Ver":
conteúdo (mídia+legenda), detalhes (formato, intervalo, exclusões
programadas, criado em, comentário ativado), seção de automação de
comentário, tabela de páginas do lote (nome, realizado em, engajamento,
status/mensagem, ações editar/remover), "Apagar lote inteiro", "Fechar".
Lista: linhas com checkbox, páginas, status, legenda, data/hora, "Ver",
excluir. Paginação de 12 por página.

## Calendário

Visão mensal com ‹ ›, "Hoje", "+ Agendar"; filtro Todas as Contas/Facebook;
cabeçalho DOM–SÁB; dia atual com círculo roxo; cada dia com "+" que abre
Agendar Post com a data pré-preenchida; dias exibem os posts agendados
(miniatura/legenda).

## Caixa de Entrada

Duas colunas. Esquerda: filtro de página "Todas as Páginas", busca "Buscar
por nome...", abas "Tudo"/"DMs"/"Comentários"; conversas com avatar, nome,
"PARA: <página>", post de origem, trecho da última mensagem, selo de não
lidas. Direita: conversa aberta com cabeçalho (avatar, nome, Facebook),
"PUBLICAÇÃO DE ORIGEM" + "Ver Post", caixa "Digite sua mensagem..." com emoji
e enviar. (Responder de verdade depende da permissão `pages_messaging` da
Meta; a estrutura e a sincronização possível estão mantidas.)

## Contas Conectadas e Páginas

Contas Conectadas: botão "Adicionar conta com Facebook" (login OAuth, vários
perfis), método de importar por token (App ID/Secret + token), "Ativar
Todas"/"Desativar Todas", busca "Buscar página ou perfil..."; cartão da conta
"Conectado ✓" com a contagem de páginas e botão de remover; lista de páginas
com botões "Horários" e "Desativar"/"Ativar" por página.

Páginas: "N páginas • M conjuntos", "+ Novo conjunto" (campo inline
"Ex: Política, Entretenimento, Clientes SP..." + Criar/Cancelar), cartões de
conjuntos ("Em ordem", "N pág.", "Editar páginas", lixeira), "TODAS AS
PÁGINAS" com busca e lista (avatar, Facebook, "Ver página").

## Central de Respostas

Lista: "N de M regras ativas", "+ Nova Configuração"; cartão com nome, selo
Ativa/Pausada, "GATILHO (COMENTÁRIO OU DM):" palavras-chave, "AÇÃO (ENVIAR
DM):" template, botões "Ativar/Desativar Automação", "Métricas", "Editar",
"Apagar", rodapé com contadores (dispararam, DMs enviadas, respostas no
comentário — últimos 7 dias). Formulário Nova Regra, na ordem:

1. "Configuração Básica": "Nome da Regra *", "Conta Conectada *" (select de
   páginas).
2. "O Gatilho": "Onde a regra escuta" — rádios Comentário (padrão)/Mensagem
   na DM/Ambos; "Se alguém comentar as palavras (separe por vírgula): *" com
   ajuda "Maiúsculas e minúsculas não importam."
3. "A Ação": "1. Enviar a Mensagem Direta na DM (Opcional):" textarea + dica
   {Nome} e [Oi|Olá] spintax + aviso Anti-Spam (7 dias); "2. Roleta de
   Respostas Públicas (Opcional):" textarea, uma opção por linha (sorteio).
4. "Etapa 2 do funil (opcional)": "Se a pessoa responder na DM (separe por
   vírgula):", "Botão na 1ª DM (opcional):" (máx. 20), "Enviar esta
   mensagem:", checkbox "Contar cliques nos links".

Botão "Salvar Configuração". Métricas da regra: períodos Hoje/7 dias/30
dias/Tudo e funil em 4 etapas (Comentaram a palavra-chave → Receberam a
resposta no comentário → Receberam a DM → Viram a DM).

## Encurtador de Links

"Encurtador de Links & Analytics". Formulário: "URL DO LINK *", "DATA DE
EXPIRAÇÃO (OPCIONAL)", "TAG OU NOME DA CAMPANHA (OPCIONAL)", "LINK
PERSONALIZADO (OPCIONAL)" (prefixo do domínio próprio + ajuda "Deixe em
branco para gerar um código automático."); "Limpar" e "Cadastrar Link".
Cartões "CLIQUES HOJE", "CLIQUES 7 DIAS", "CLIQUES 30 DIAS", "VISITANTES
ÚNICOS", "Total geral de cliques". Abas "Métricas & Gráficos" e "Gerenciador
de Links (N)": gráfico "Trajetória de Cliques" (Hoje/7 Dias/30 Dias),
"ORIGENS DO TRÁFEGO (REFERRERS)", "DISPOSITIVOS DE ACESSO"; gerenciador com
busca "Buscar por tag, link encurtado ou URL original..." e "Exibindo X de Y
links".

## Link na Bio

"Construtor de Link na Bio" + "Salvar Alterações". "Configurações Básicas":
"URL Personalizada" (prefixo do domínio + slug), "Título / Nome", "Foto de
Perfil" (URL ou upload), "Descrição / Biografia", "Cor Principal (Botões)",
"Cor de Fundo". "Botões e Links": "Adicionar Botão" (cartão com "Texto do
botão", URL, lixeira). "Preview ao Vivo": mockup de celular atualizando em
tempo real.

## Insights

Cartões: "ALCANCE — no mês", "VIEWS DE VÍDEO — no mês", "VISITAS À PÁGINA —
no mês", "ENGAJAMENTOS — no mês", "SEGUIDORES TOTAIS", "VAR. SEGUIDORES — no
mês"; períodos Hoje/7 dias/30 dias; "Atualizar métricas"; abas "Posts
Publicados"/"Páginas"; busca "Buscar no texto do post..."; "Desempenho por
Publicação" (clicar abre o detalhe do post).

## Infraestrutura (resumo)

- Login do painel por senha única + cookie de sessão.
- Robô publicador na rota `/api/cron`, protegido por segredo, chamado a cada
  1 minuto por um agendador externo.
- Upload de mídia direto do navegador para o Vercel Blob (o painel guarda a
  URL pública).
- Banco Postgres via Drizzle (só depende de `DATABASE_URL`; a migração de provedor está no README, seção “Migração do banco: Neon → Supabase”).
- Publicação somente pela API oficial da Meta (Graph API), com o token de
  cada Página guardado no servidor.
