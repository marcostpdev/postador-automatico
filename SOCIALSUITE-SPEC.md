# Especificação SocialSuite (mapeamento de 2026-12-09) — referência para alinhar o Postador Vercel

Objetivo: funções e layout iguais ao SocialSuite, SEM limites/bloqueios de plano (tudo liberado), cores roxo/violeta próximas (#6D28D9), textos em pt-BR.

## Estrutura geral
- Menu lateral com grupos, nesta ordem: PRINCIPAL — Dashboard, Caixa de Entrada; PUBLICAÇÕES — Agendar Post, Fila de Posts, Calendário, Insights; GERENCIAR — Contas Conectadas, Páginas, Central de Respostas, Encurtador de Links, Link na Bio; SISTEMA/CONTA — Guia da API Meta, Configurações. (No Postador, manter também o bloco do robô em Configurações.)
- Cores de status: verde = sucesso/ativo/publicado; âmbar = agendado; vermelho = excluir/falhas; roxo = primário.

## Dashboard
Cartões em grade: "POSTS NA FILA", "TAXA DE SUCESSO" (%), "PÁGINAS CONECTADAS", "FALHAS RECENTES", "DMS AUTOMÁTICAS", "RESPOSTAS AUTOMÁTICAS". Abaixo, gráfico "Atividade recente — 7 dias antes e depois" com séries Publicados (verde) e Agendados (roxo). Clicar num cartão abre a tela correspondente.

## Agendar Post (tela principal) — abas: "Post Único", "Em Lote", "Via CSV", "Compartilhar"
Layout: formulário à esquerda + "Preview da Publicação" à direita (miniatura da página, selo do formato, prévia em tempo real da legenda e das mídias; vazio: "Nenhuma mídia selecionada").

### Post Único — campos NA ORDEM:
1. "Selecione as páginas destino..." — seletor com busca "Buscar página ou conjunto por nome...", botões "Selecionar Filtradas (N)" e "Limpar (0)", seção CONJUNTOS (conjuntos com "— Em ordem") e lista de páginas com checkbox; rótulo mostra "N página(s) selecionada(s)".
2. "FORMATO DA PUBLICAÇÃO" — botões Feed (padrão), Reels, Story.
3. "LEGENDA DO POST" — textarea placeholder "Digite a legenda do seu post..."; abaixo botões "Emoji", "Spintax", "{Nome}"; contador de caracteres; suporte a {nome}, {primeiro_nome} e spintax [Olá|Oi].
4. Toggle "Manter legenda e comentário" — "Ligado: a legenda e o 1º comentário continuam preenchidos após publicar/agendar (só o F5 zera)."
5. "MÍDIA" — área tracejada "Clique ou arraste", subtítulo "Imagens (.jpg, .png) ou Vídeos (.mp4)"; ao adicionar: MINIATURAS visíveis com opção de remover (corrigir o bug atual: selecionar imagem e ela não aparece). Aceitar 1–10 arquivos, até 60 MB. Manter também "Escolher da galeria do celular" e links de mídia por URL.
6. "Primeiro Comentário (Opcional)" — textarea "Adicione hashtags ou um comentário fixado..." + emoji; "Anexar imagem ao comentário (Apenas Facebook)" — área clique/arraste com miniatura.
7. Botão "+ Adicionar 2º comentário (em outro horário)" → "Segundo Comentário (Opcional)": textarea "Ex: Gostou? Salva o post para fazer depois!", "Remover 2º comentário", e "Publicar X depois que o post for publicado" com select: 15 minutos, 30 minutos, 1 hora (padrão), 2 horas, 3 horas, 6 horas, 12 horas, 24 horas, 2 dias, 7 dias.
8. Painel "Opções":
   - "DATA E HORA" — datetime-local pré-preenchido com agora +1h; checkbox "Usar Grade de Horários" (some a data; usa o próximo horário da grade da página).
   - "AGENDAR EXCLUSÃO DO POST?" — toggle; select: Não apagar automaticamente, Após 1 dia, 3 dias, 7 dias, 8 dias, 10 dias, 15 dias, 30 dias, Definir data e hora exata (abre picker).
   - "COMPARTILHAR LINK (Opcional — apenas Facebook)" — campo Link "https://...".
   - "PUBLICAR DE NOVO" — toggle; ligado: linhas de republicação (1ª no horário do post; "+ Adicionar horário" com select de intervalo 15 min–7 dias e select de apagar por publicação: Não apagar, 15 min depois, 30 min, 40 min, 1 h depois (padrão), 2 h, 3 h, 6 h, 12 h, 1 dia, 2 dias, 3 dias, 7 dias depois; "Tirar este horário"); "Repetir N vezes a cada X" (N 2–20, intervalo) + "Preencher"; linha do tempo textual (publica/apaga); resumo "N publicações × M páginas = T posts na Fila".
9. Rodapé: "Limpar tudo", "Publicar Agora", "Agendar Post" (Agendar desabilitado sem data/hora válida).
- Botões "Modelos" e "Salvar modelo" no topo (modelos de legenda/comentário salvos pelo usuário).

### Em Lote
"Adicionar Mídia (Foto ou Vídeo)" — área "Arraste ou clique para escolher / Imagens (.jpg, .png) ou Vídeos (.mp4)"; cada arquivo vira um post na lista "OS POSTS — N itens" (legenda editável por item, páginas destino e agendamento em sequência/grade).

### Via CSV
Importação de planilha CSV (no SocialSuite é do plano Ouro; no Postador é LIBERADA): upload do arquivo + instruções do formato + resultado da importação.

### Compartilhar
"Apenas Facebook". "Configurações Globais": "Intervalo entre páginas" (10 segundos padrão, 20, 30, 45 segundos, 1 minuto, 2, 3, 5, 10, 15, 20, 30 minutos, 1 hora, Personalizado com Min/Seg). Lista de links: "Link #N" com "LINK PARA COMPARTILHAR" ("Cole o link do post..."), "LEGENDA", "DATA E HORA", "AGENDAR EXCLUSÃO" (Não apagar + tempos), "PUBLICAR DE NOVO" (toggle). "+ Adicionar Link". Rodapé: "Publicar Agora", "Agendar Todos (N)".

## Grade de Horários (em Contas Conectadas, botão "Horários" por página)
Modal "Grades de Horários — <página>": lista de grades, "+ Nova Grade". Nova Grade: "Nome:" ("Ex: Grade de Reels"), "Fuso Horário:" (Brasília (padrão), Manaus, Portugal (Lisboa), Londres, Espanha (Madrid), Nova York, Los Angeles, Argentina, Colômbia, México), "Adição Rápida:" (hora + "Adicionar a Todos"), 7 blocos Domingo–Sábado com "+" para adicionar horários e chips removíveis. Salvar grade por página.

## Fila de Posts
Abas "Agendados", "Publicados", "Falhas". Filtros: "Todas as Páginas", tipo Todos/Feed/Reels/Stories, "Selecionar todos", "Atualizar", alternância grade/lista, ações em massa "Reagendar (N)" e "Apagar (N)". Cartão (grade): ícone Facebook, selo "N páginas", formato, status (Agendado âmbar / Publicando azul / Publicado verde / Falha vermelho), imagem da mídia, legenda truncada com 💬 se houver 1º comentário, data/hora do post, "Criado em", botões "Ver", "Editar lote", "Excluir lote". Modal "Ver": conteúdo (mídia+legenda), detalhes (formato, intervalo, exclusões programadas, criado em, comentário ativado), seção "AUTOMAÇÃO DE COMENTÁRIO" (conteúdo, intervalo), tabela de páginas do lote (nome, realizado em, engajamento, status/mensagem, ações editar/remover), "Apagar lote inteiro", "Fechar". Lista: linhas com checkbox, páginas, status, legenda, data/hora, "Ver", excluir. Paginação 12 por página.

## Calendário
Visão mensal com ‹ ›, "Hoje", "+ Agendar"; filtro Todas as Contas/Facebook; cabeçalho DOM–SÁB; dia atual com círculo roxo; cada dia com "+" que abre Agendar Post com a data pré-preenchida; dias exibem os posts agendados (miniatura/legenda).

## Caixa de Entrada
Duas colunas. Esquerda: filtro de página "Todas as Páginas", busca "Buscar por nome...", abas "Tudo"/"DMs"/"Comentários"; conversas com avatar, nome, "PARA: <página>", post de origem, trecho da última mensagem, selo de não lidas. Direita: conversa aberta com cabeçalho (avatar, nome, Facebook), "PUBLICAÇÃO DE ORIGEM" + "Ver Post", caixa "Digite sua mensagem..." com emoji e enviar. (Responder de verdade depende de pages_messaging; manter a estrutura e a sincronização possível.)

## Contas Conectadas e Páginas
Contas: "Adicionar Perfil", filtros, "Ativar Todas"/"Desativar Todas", busca "Buscar página ou perfil..."; cartão da conta Facebook "Conectado ✓" com "Atualizar"; lista de páginas com botões "Horários" e "Desativar"/"Ativar" por página. Manter o passo 1 (App ID/Secret) e o passo 2 (importar por token) do Postador nesta tela. Páginas: "N páginas • M conjuntos", "+ Novo conjunto" (campo inline "Ex: Política, Entretenimento, Clientes SP..." + Criar/Cancelar), cartões de conjuntos ("Em ordem", "N pág.", "Editar páginas", lixeira), "TODAS AS PÁGINAS" com busca e lista (avatar, Facebook, "Ver página").

## Central de Respostas
Lista: "N de M regras ativas", "+ Nova Configuração"; cartão com nome, selo Ativa/Pausada, "GATILHO (COMENTÁRIO OU DM):" palavras-chave, "AÇÃO (ENVIAR DM):" template, botões "Ativar/Desativar Automação", "Métricas", "Editar", "Apagar", rodapé com contadores (dispararam, DMs enviadas, respostas no comentário — últimos 7 dias). Formulário Nova Regra, na ordem: 1) "Configuração Básica": "Nome da Regra *", "Conta Conectada *" (select de páginas). 2) "O Gatilho": "Onde a regra escuta" rádios Comentário (padrão)/Mensagem na DM/Ambos; "Se alguém comentar as palavras (separe por vírgula): *" com ajuda "Maiúsculas e minúsculas não importam." 3) "A Ação": "1. Enviar a Mensagem Direta na DM (Opcional):" textarea + dica {Nome} e [Oi|Olá] spintax + aviso Anti-Spam (7 dias); "2. Roleta de Respostas Públicas (Opcional):" textarea uma opção por linha (sorteio). 4) "Etapa 2 do funil (opcional)": "Se a pessoa responder na DM (separe por vírgula):", "Botão na 1ª DM (opcional):" (máx. 20), "Enviar esta mensagem:", checkbox "Contar cliques nos links". Botão "Salvar Configuração". Métricas da regra: períodos Hoje/7 dias/30 dias/Tudo e funil em 4 etapas (Comentaram a palavra-chave → Receberam a resposta no comentário → Receberam a DM → Viram a DM).

## Encurtador de Links
"Encurtador de Links & Analytics". Formulário: "URL DO LINK *", "DATA DE EXPIRAÇÃO (OPCIONAL)", "TAG OU NOME DA CAMPANHA (OPCIONAL)", "LINK PERSONALIZADO (OPCIONAL)" (prefixo do domínio próprio + ajuda "Deixe em branco para gerar um código automático."); "Limpar" e "Cadastrar Link". Cartões "CLIQUES HOJE", "CLIQUES 7 DIAS", "CLIQUES 30 DIAS", "VISITANTES ÚNICOS", "Total geral de cliques". Abas "Métricas & Gráficos" e "Gerenciador de Links (N)": gráfico "Trajetória de Cliques" (Hoje/7 Dias/30 Dias), "ORIGENS DO TRÁFEGO (REFERRERS)", "DISPOSITIVOS DE ACESSO"; gerenciador com busca "Buscar por tag, link encurtado ou URL original..." e "Exibindo X de Y links".

## Link na Bio
"Construtor de Link na Bio" + "Salvar Alterações". "Configurações Básicas": "URL Personalizada" (prefixo do domínio + slug), "Título / Nome", "Foto de Perfil" (URL ou upload), "Descrição / Biografia", "Cor Principal (Botões)", "Cor de Fundo". "Botões e Links": "Adicionar Botão" (cartão com "Texto do botão", URL, lixeira). "Preview ao Vivo": mockup de celular atualizando em tempo real.

## Insights (LIBERADO no Postador)
Cartões: "ALCANCE — no mês", "VIEWS DE VÍDEO — no mês", "VISITAS À PÁGINA — no mês", "ENGAJAMENTOS — no mês", "SEGUIDORES TOTAIS", "VAR. SEGUIDORES — no mês"; períodos Hoje/7 dias/30 dias; "Atualizar métricas"; abas "Posts Publicados"/"Páginas"; busca "Buscar no texto do post..."; "Desempenho por Publicação" (clicar abre detalhe do post).

## Observações
- Nada de cadeados/upgrade: todas as funções liberadas.
- Manter: login por senha do painel, robô /api/cron, upload via Vercel Blob, banco Neon.
- Prioridade 1: Agendar Post (layout 2 colunas com preview, campos na ordem, upload com miniaturas funcionando) + menu igual.
- Prioridade 2: Fila (abas/modal/lote), Calendário, Dashboard, Contas/Páginas com Grades de Horários.
- Prioridade 3: Central de Respostas (formulário completo + métricas), Encurtador (analytics), Link na Bio (preview), Insights, Compartilhar, CSV, Modelos.
