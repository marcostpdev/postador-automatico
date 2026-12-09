# Postador Automático do Facebook — versão independente (Vercel)

Um painel completo, **seu**, para agendar e publicar posts nas suas Páginas do
Facebook pela **API oficial da Meta** — sem mensalidade de terceiros. É a
versão standalone do Postador: roda na sua conta da Vercel, com banco de dados
seu e o código no seu GitHub.

> Esta pasta é um projeto separado do Space do Muse. Nada aqui altera o
> Space atual; os dois podem conviver.

## O que tem dentro

- **Dashboard** — páginas conectadas, agendados, publicados, falhas e o botão
  “Rodar robô agora”.
- **Contas Conectadas** — importar todas as Páginas de uma vez a partir de um
  token de usuário (com troca automática por token de longa duração ~60 dias)
  ou conectar uma Página manualmente (ID + token da Página). Em caso de erro,
  a mensagem aparece em português ao lado do botão e **o token colado não é
  apagado**.
- **Agendar Post** — único ou em lote (várias Páginas × vários horários),
  Feed/Reels/Story, link, 1–10 mídias por URL, **grade de horários**,
  **primeiro comentário** (com imagem opcional), **segundo comentário** em
  outro horário, **repetir post** com intervalo e opção de **excluir o post
  anterior ao repetir**.
- **Fila de Posts** — agendados/publicados/falhas, reagendar, apagar um ou
  em massa.
- **Calendário** mensal dos posts.
- **Páginas e Conjuntos** — grupos de Páginas (estilo CC1/CC2) para agendar
  em várias de uma vez.
- **Caixa de Entrada** — lista básica das conversas das Páginas (sincroniza
  sob demanda; responder continua no Facebook/Messenger).
- **Central de Respostas** — regras por palavra-chave (versão simplificada:
  regras salvas e gerenciáveis; o envio automático por DM depende das
  permissões de mensagens do seu app na Meta).
- **Encurtador de Links** — links curtos no seu próprio domínio
  (`/s/codigo`), com contagem de cliques.
- **Link na Bio** — página pública em `/minhabio`.
- **Insights** — curtidas, seguidores, alcance e engajamento básicos por
  Página.
- **Guia da API Meta** — passo a passo dentro do painel.
- **Robô publicador** — a cada 5 minutos publica os posts vencidos, posta os
  comentários automáticos e agenda as repetições. Quem chama o robô é um
  **agendador externo gratuito** (cron-job.org), porque o Vercel Cron do
  plano Hobby é limitado — ver a seção “Robô automático” abaixo.

## Arquitetura

| Peça | Escolha |
|---|---|
| App | **Next.js (App Router) + TypeScript** — páginas do painel + rotas de API no mesmo projeto |
| Banco | **Postgres** via `DATABASE_URL` (Neon, oferecido na Vercel em Storage/Marketplace) |
| ORM | **Drizzle** (schema em `lib/schema.ts`, migração em `drizzle/`) |
| Robô | Rota `GET`/`POST /api/cron` protegida por `CRON_SECRET`, chamada a cada 5 min por um **agendador externo gratuito** (cron-job.org); o `vercel.json` mantém só um cron diário de reserva (limite do plano Hobby) |
| Meta | Graph API `v21.0`, só no servidor (`lib/meta.ts`) |
| Acesso ao painel | Senha única em `PAINEL_SENHA` + cookie de sessão (painel pessoal, um usuário) |

Credenciais: o **App ID/App Secret** podem ser salvos pelo próprio painel
(tela Configurações, com **validação na Meta ao salvar**) e ficam no banco;
`META_APP_ID`/`META_APP_SECRET` no ambiente servem de reserva. Tokens de
página ficam no banco. **Nenhum segredo vai para o código nem para o Git.**

## Rodando localmente

Pré-requisitos: Node 20+ e um Postgres (local ou um Neon gratuito).

```bash
npm install
cp .env.example .env.local   # preencha DATABASE_URL, PAINEL_SENHA, CRON_SECRET
npm run db:push              # cria as tabelas (ou use o botão no painel)
npm run dev                  # http://localhost:3000
```

Sem `db:push`, também funciona: entre no painel e, em **Configurações →
Banco de dados**, clique em **“Criar/verificar tabelas”** (rota
`POST /api/setup`, idempotente).

Testes (API da Meta simulada, sem credenciais reais):

```bash
npm test
npm run build
```

## Publicando (GitHub + Vercel)

1. **GitHub:** crie um repositório novo (ex.: `postador-automatico`) e envie
   o conteúdo desta pasta (sem `node_modules`, já ignorado no `.gitignore`).
2. **Banco (Neon):** na Vercel, abra seu projeto → **Storage → Create
   Database → Neon** (Marketplace). A integração cria a variável
   `DATABASE_URL` automaticamente no projeto.
3. **Vercel:** **Add New → Project → Import** do repositório do GitHub.
   Framework: Next.js (detectado sozinho). Antes do primeiro deploy, defina
   as variáveis de ambiente:
   - `DATABASE_URL` (vem do Neon, se usar a integração)
   - `PAINEL_SENHA` — a senha que você vai usar para entrar no painel
   - `CRON_SECRET` — um texto longo e aleatório qualquer. É o segredo que o
     agendador externo (passo 5) usa para chamar o robô com segurança; sem
     ele, a rota `/api/cron` recusa qualquer chamada.
   - `META_APP_ID` / `META_APP_SECRET` — **opcionais** (dá para salvar pelo
     painel depois)
4. **Deploy.** Depois de no ar:
   - Entre com a `PAINEL_SENHA`.
   - Em **Configurações**, clique em **Criar/verificar tabelas** (uma vez).
   - Salve o **App ID/Secret** (o painel valida na Meta).
   - Em **Contas Conectadas**, cole o token do Graph API Explorer e importe
     suas Páginas.
5. **Agendador externo (robô a cada 5 minutos).** Siga a seção
   “Robô automático” logo abaixo — sem esse cadastro, o robô só roda pelo
   botão manual ou 1 vez por dia.

## Robô automático (agendador externo gratuito)

O robô vive na rota `/api/cron` e precisa ser **chamado** a cada 5 minutos
para publicar os posts vencidos. Quem faz essa chamada é um agendador
externo gratuito, o **cron-job.org**:

**Por que não o Vercel Cron?** No plano **Hobby** (gratuito) da Vercel, cron
só pode rodar **1 vez por dia** — um agendamento de 5 em 5 minutos
(`*/5 * * * *`) é recusado/limitado nesse plano e exigiria o plano Pro. Por
isso o `vercel.json` mantém apenas um cron **diário de reserva**
(`0 12 * * *`, 12:00 UTC) e o caminho principal é o agendador externo.

**Passo a passo (uns 3 minutos):**

1. Com o app já no ar, entre no painel → **Configurações** → bloco
   **“Robô automático (agendador externo)”**. Lá está a URL completa do robô
   (o endereço do seu app + `/api/cron?secret=SEU_CRON_SECRET`), mascarada,
   com botão **Mostrar** e **Copiar URL completa**.
2. Crie uma conta grátis em **cron-job.org** e entre no painel.
3. Clique em **Create cronjob**.
4. Cole a **URL completa** copiada do painel (ela já contém o segredo).
5. Método: **GET**. Intervalo: **a cada 5 minutos** (every 5 minutes).
6. Salve e clique em **Run now** para testar na hora. Volte ao painel em
   Configurações: o bloco mostra a **última execução** do robô (data/hora e
   quantos posts publicaram/falharam).

**Segurança:** a rota aceita o segredo pelo cabeçalho
`Authorization: Bearer <CRON_SECRET>` ou pelo parâmetro `?secret=` (o
cron-job.org usa a URL). Sem segredo ou com segredo errado, responde **401**
e não executa nada. Não compartilhe a URL com o segredo — quem tiver o link
consegue disparar o robô (mas não entra no painel nem acessa suas contas).
Se vazar, troque o `CRON_SECRET` nas variáveis da Vercel, faça novo deploy e
atualize a URL no cron-job.org.

**Alternativas:** o botão **“Rodar robô agora”** (Dashboard/Fila) publica na
hora, sem agendador; e no plano **Pro** da Vercel dá para voltar o cron de
5 em 5 minutos no `vercel.json` e dispensar o serviço externo.

## Conectando o app da Meta (resumo)

O painel tem o guia completo em **Guia da API Meta**. Em resumo:
developers.facebook.com → criar app tipo Empresa → Configurações → Básico
(App ID + Chave secreta) → Graph API Explorer com as permissões
`pages_show_list, pages_read_engagement, pages_manage_posts,
pages_read_user_content` → colar o token em Contas Conectadas.

## Limitações honestas

- **Plano Hobby da Vercel:** o Vercel Cron no Hobby só roda 1× por dia —
  por isso o robô de 5 em 5 minutos depende do **agendador externo
  gratuito** (cron-job.org), que é o caminho principal documentado acima.
  Se o cron-job.org ficar fora do ar, os posts não se perdem: ficam na fila
  como “agendados” e saem na próxima execução (externa, manual ou na reserva
  diária da Vercel).
- **Upload de mídia:** funções serverless têm limite de tamanho de requisição
  (~4,5 MB) e disco temporário. Por isso o painel trabalha com **URLs de
  mídia** (hospede a foto/vídeo em algum lugar público e cole o link) em vez
  de upload direto de arquivos grandes.
- **Reels/Story:** a API da Meta tem fluxos próprios e restrições (ex.:
  Reels exige processamento assíncrono do vídeo; Story de Página tem suporte
  limitado). O robô tenta publicar no melhor esforço e registra o erro exato
  na Fila quando a Meta recusa — Feed e fotos são o caminho sólido.
- **Token de longa duração:** dura ~60 dias. Quando expirar, gere um token
  novo no Graph API Explorer e importe de novo (Páginas, fila e histórico não
  se perdem).
- **App em modo de desenvolvimento:** funciona só para você (e quem tiver
  função no app) — suficiente para uso pessoal. Uso para terceiros exige
  revisão do app pela Meta.
- **Caixa de Entrada e Central de Respostas** são versões simplificadas em
  relação a ferramentas pagas: listam e organizam, mas responder/enviar DM
  em massa depende de permissões avançadas da Meta (`pages_messaging`) e da
  revisão do app.

## Estrutura

```
app/            páginas do painel e rotas de API (inclui /api/cron e /s/[code])
components/     casca do painel (menu) e utilidades do cliente
lib/            schema do banco, cliente da Meta, robô, agendamento, autenticação
drizzle/        migração SQL gerada
tests/          testes com a Graph API simulada (vitest)
vercel.json     cron diário de reserva para /api/cron (o de 5 em 5 min é o agendador externo)
.env.example    todas as variáveis explicadas
```
