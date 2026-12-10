# Publix — minhas publicações no automático

Projeto pessoal que eu criei para cuidar das minhas Páginas do Facebook sem
depender de assinatura mensal de terceiros: eu agendo os posts uma vez e o
**Publix** publica tudo sozinho, na ordem e no horário que eu definir, usando
a **API oficial da Meta**.

Ele roda na minha conta da Vercel, com banco de dados próprio e o código aqui
neste repositório. A especificação completa das telas está em
[docs/funcionalidades.md](docs/funcionalidades.md).

## O que o Publix faz

- **Dashboard** — páginas conectadas, posts na fila, taxa de sucesso, falhas
  recentes e atividade dos últimos dias (gráfico de publicados × agendados).
- **Agendar Post** — post único, em lote, via CSV ou compartilhamento de
  link. Feed/Reels/Story, 1–10 mídias **da galeria do celular ou por URL**,
  legenda com emoji, spintax e variável {nome}, **primeiro comentário** (com
  imagem opcional), **segundo comentário** em outro horário, **grade de
  horários**, **repetir post** com intervalo, **exclusão agendada** do post e
  modelos de legenda salvos.
- **Ordem de postagem numerada** — no seletor de páginas, cada página ganha
  um número na ordem em que eu clico (1, 2, 3...). A nº 1 posta primeiro, a
  nº 2 em seguida, e assim por diante — inclusive com o **intervalo entre
  páginas** que eu escolher (na hora exata ou 1, 3, 5, 10, 15, 30 minutos).
- **Fila de Posts** — agendados/publicados/falhas, com reagendar, ações em
  massa e link "Ver no Facebook" depois de publicado.
- **Calendário** mensal dos posts.
- **Contas Conectadas** — conectar perfis pelo botão "Adicionar conta com
  Facebook" (OAuth) ou importar as Páginas por token; **Páginas e Conjuntos**
  para agendar em grupos de páginas de uma vez; grades de horários por
  página.
- **Caixa de Entrada** — conversas das Páginas sincronizadas sob demanda.
- **Central de Respostas** — regras por palavra-chave com DM automática em
  spintax, roleta de respostas públicas, etapa 2 do funil e métricas.
- **Encurtador de Links** — links curtos no meu próprio domínio (`/s/codigo`)
  com analytics de cliques.
- **Link na Bio** — página pública em `/minhabio`, com preview de celular.
- **Insights** — alcance, seguidores e engajamento por Página.
- **Guia da API Meta** — o passo a passo que eu mesmo sigo para configurar o
  app da Meta, dentro do painel.
- **Robô publicador** — a cada 1 minuto ele publica os posts vencidos (na
  ordem numerada), posta os comentários automáticos, executa as repetições e
  as exclusões agendadas.
- **PWA instalável** — instalo o Publix na tela inicial do celular (Android e
  iPhone) e uso como aplicativo, em tela cheia.

## Arquitetura

| Peça | Escolha |
|---|---|
| App | **Next.js (App Router) + TypeScript** — páginas do painel + rotas de API no mesmo projeto |
| Banco | **Postgres** (Neon) via `DATABASE_URL`, com **Drizzle** (schema em `lib/schema.ts`, migração em `drizzle/`) |
| Arquivos | **Vercel Blob** — fotos/vídeos enviados da galeria do celular (upload direto do navegador, sem passar pela função serverless) |
| Robô | Rota `GET`/`POST /api/cron` protegida por `CRON_SECRET`, chamada a cada 1 min por um **agendador externo gratuito** (cron-job.org); o `vercel.json` mantém um cron diário de reserva (limite do plano Hobby) |
| Meta | Graph API, só no servidor (`lib/meta.ts`) |
| Acesso ao painel | Senha única em `PAINEL_SENHA` + cookie de sessão (painel pessoal, um usuário), com bloqueio temporário por IP após tentativas erradas |

Credenciais: o **App ID/App Secret** do meu app da Meta podem ser salvos pelo
próprio painel (tela Configurações, com **validação na Meta ao salvar**) e
ficam no banco; `META_APP_ID`/`META_APP_SECRET` no ambiente servem de
reserva. Tokens de página ficam no banco. **Nenhum segredo vai para o código
nem para o Git.**

## Rodando localmente

Pré-requisitos: Node 20+ e um Postgres (local ou um Neon gratuito).

```bash
npm install
cp .env.example .env.local   # preencha DATABASE_URL, PAINEL_SENHA, CRON_SECRET
                             # (BLOB_READ_WRITE_TOKEN é opcional: só para a galeria)
npm run db:push              # cria as tabelas (ou use o botão no painel)
npm run dev                  # http://localhost:3000
```

Sem `db:push`, também funciona: entro no painel e, em **Configurações →
Banco de dados**, clico em **“Criar/verificar tabelas”** (rota
`POST /api/setup`, idempotente).

Testes (API da Meta simulada, sem credenciais reais):

```bash
npm test
npm run build
```

## Publicando (GitHub + Vercel)

1. **Banco (Neon):** na Vercel, abro o projeto → **Storage → Create Database
   → Neon** (Marketplace). A integração cria a variável `DATABASE_URL`
   automaticamente no projeto.
2. **Vercel:** **Add New → Project → Import** deste repositório do GitHub.
   Framework: Next.js (detectado sozinho). Antes do primeiro deploy, defino
   as variáveis de ambiente:
   - `DATABASE_URL` (vem do Neon, se usar a integração)
   - `PAINEL_SENHA` — a senha que uso para entrar no painel
   - `CRON_SECRET` — um texto longo e aleatório qualquer. É o segredo que o
     agendador externo (passo 4) usa para chamar o robô com segurança; sem
     ele, a rota `/api/cron` recusa qualquer chamada.
   - `META_APP_ID` / `META_APP_SECRET` — **opcionais** (dá para salvar pelo
     painel depois)
3. **Deploy.** Depois de no ar:
   - Entro com a `PAINEL_SENHA`.
   - Em **Configurações**, clico em **Criar/verificar tabelas** (uma vez).
   - Salvo o **App ID/Secret** (o painel valida na Meta).
   - Em **Contas Conectadas**, conecto meu perfil ou colo o token e importo
     minhas Páginas.
4. **Agendador externo (robô a cada 1 minuto).** Sigo a seção
   “Robô automático” logo abaixo — sem esse cadastro, o robô só roda pelo
   botão manual ou 1 vez por dia.
5. **Armazenamento de arquivos (opcional, para a galeria).** Sigo a seção
   “Arquivos da galeria (Vercel Blob)” — sem ele, o painel funciona
   normalmente, só que as mídias dos posts são apenas por link.

## Robô automático (agendador externo gratuito)

O robô vive na rota `/api/cron` e precisa ser **chamado** a cada 1 minuto
para publicar os posts vencidos. Quem faz essa chamada é um agendador
externo gratuito, o **cron-job.org**:

**Por que não o Vercel Cron?** No plano **Hobby** (gratuito) da Vercel, cron
só pode rodar **1 vez por dia** — um agendamento de 1 em 1 minuto
(`* * * * *`) é recusado/limitado nesse plano e exigiria o plano Pro. Por
isso o `vercel.json` mantém apenas um cron **diário de reserva**
(`0 12 * * *`, 12:00 UTC) e o caminho principal é o agendador externo.

**Passo a passo (uns 3 minutos):**

1. Com o app no ar, entro no painel → **Configurações** → bloco **“Robô
   automático (agendador externo)”**. Lá está a URL completa do robô (o
   endereço do app + `/api/cron?secret=SEU_CRON_SECRET`), mascarada, com
   botão **Mostrar** e **Copiar URL completa**.
2. Crio uma conta grátis em **cron-job.org** e entro no painel.
3. Clico em **Create cronjob**.
4. Colo a **URL completa** copiada do painel (ela já contém o segredo).
5. Método: **GET**. Intervalo: **a cada 1 minuto** (every 1 minute).
6. Salvo e clico em **Run now** para testar na hora. Volto ao painel em
   Configurações: o bloco mostra a **última execução** do robô (data/hora e
   quantos posts publicaram/falharam).

**Segurança:** a rota aceita o segredo pelo cabeçalho
`Authorization: Bearer <CRON_SECRET>` ou pelo parâmetro `?secret=` (o
cron-job.org usa a URL). Sem segredo ou com segredo errado, responde **401**
e não executa nada. Não compartilho a URL com o segredo — quem tiver o link
consegue disparar o robô (mas não entra no painel nem acessa minhas contas).
Se vazar, troco o `CRON_SECRET` nas variáveis da Vercel, faço novo deploy e
atualizo a URL no cron-job.org.

**Alternativas:** o botão **“Rodar robô agora”** publica na hora, sem
agendador; e no plano **Pro** da Vercel dá para voltar o cron de 1 em 1
minuto no `vercel.json` e dispensar o serviço externo.

## Arquivos da galeria (Vercel Blob)

No **Agendar Post**, além de colar links de mídia, toco em **“Escolher da
galeria do celular”** e envio fotos e vídeos direto do aparelho — com prévia
em miniaturas, botão de remover cada item e mistura livre com os links
colados, até **10 mídias por post** no total.

**Como o upload funciona:** o arquivo **não passa pela função serverless**
(que tem limite de ~4,5 MB por requisição). O navegador pede um token de
curta duração à rota `POST /api/media/upload` (que só responde para quem está
logado no painel) e sobe o arquivo **direto para o Vercel Blob** usando
`@vercel/blob/client`. O limite por arquivo é **60 MB** (validado no
navegador e reforçado no token). Ao final, o post guarda a **URL pública** do
arquivo no Blob, igual a uma mídia por link — e o robô publica do mesmo
jeito: a Graph API busca a URL pública para fotos e recebe a URL como
`file_url` para vídeos.

**Como ativar (uma vez, na Vercel):**

1. Abro o projeto na Vercel → aba **Storage**.
2. **Create → Blob** → crio o armazenamento público e **vinculo (Connect)**
   ao projeto.
3. A Vercel injeta automaticamente a variável do token do Blob no projeto
   (o código lê `PUBLIC_BLOB_READ_WRITE_TOKEN` primeiro e
   `BLOB_READ_WRITE_TOKEN` como reserva). Faço um **novo deploy** para o app
   enxergar a variável.
4. Pronto: no Agendar Post, o botão da galeria fica ativo. A tela consulta
   `GET /api/media` para saber se o armazenamento está conectado.

**Sem o Blob conectado**, a área de upload mostra o aviso “envio da galeria
ainda não ativado — falta conectar o armazenamento de arquivos na Vercel” e o
campo de links de mídia continua funcionando normalmente.

## Conectando o app da Meta (resumo)

O painel tem o guia completo em **Guia da API Meta**. Em resumo:
developers.facebook.com → criar app tipo Empresa → Configurações → Básico
(App ID + Chave secreta) → salvar no painel → conectar o perfil pelo botão
"Adicionar conta com Facebook" ou gerar um token com as permissões
`pages_show_list, pages_read_engagement, pages_manage_posts,
pages_manage_engagement` e importar as Páginas em Contas Conectadas.

## Limitações honestas

- **Plano Hobby da Vercel:** o Vercel Cron no Hobby só roda 1× por dia — por
  isso o robô de 1 em 1 minuto depende do **agendador externo gratuito**
  (cron-job.org), que é o caminho principal documentado acima. Se o
  cron-job.org ficar fora do ar, os posts não se perdem: ficam na fila como
  “agendados” e saem na próxima execução (externa, manual ou na reserva
  diária da Vercel).
- **Upload de mídia:** funções serverless têm limite de tamanho de requisição
  (~4,5 MB). Por isso o envio da galeria **não** passa pela função: o
  navegador sobe o arquivo direto para o **Vercel Blob** (limite de
  **60 MB por arquivo**) e o post guarda a URL pública resultante. Mídias por
  link continuam funcionando, com ou sem o Blob conectado.
- **Reels/Story:** a API da Meta tem fluxos próprios e restrições (ex.: Reels
  exige processamento assíncrono do vídeo; Story de Página tem suporte
  limitado). O robô tenta publicar no melhor esforço e registra o erro exato
  na Fila quando a Meta recusa — Feed e fotos são o caminho sólido.
- **Token de longa duração:** dura ~60 dias. Quando expirar, gero um token
  novo e importo de novo (Páginas, fila e histórico não se perdem). Com o
  usuário do sistema do meu portfólio comercial, o token pode ser permanente.
- **App da Meta publicado:** para os posts aparecerem para todo mundo (e não
  só para quem tem função no app), o app precisa estar no modo **Publicado**
  na Meta — foi o que eu fiz, com as páginas de privacidade/termos/exclusão
  de dados servidas pelo próprio painel.
- **Caixa de Entrada e Central de Respostas:** listar e organizar funciona;
  responder/enviar DM depende de permissões avançadas da Meta
  (`pages_messaging`) e da revisão do app.

## Estrutura

```
app/            páginas do painel e rotas de API (inclui /api/cron, /api/media/upload e /s/[code])
components/     casca do painel (menu em grupos, barra superior) e o seletor de páginas
lib/            schema do banco, cliente da Meta, robô, agendamento, autenticação, ordem de postagem
docs/           especificação funcional do painel
drizzle/        migração SQL gerada
tests/          testes com a Graph API simulada (vitest)
vercel.json     cron diário de reserva para /api/cron (o de 1 em 1 min é o agendador externo)
.env.example    todas as variáveis explicadas
```

---

Publix é um projeto pessoal, feito para o meu uso. 🙂
