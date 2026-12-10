import { and, asc, eq, inArray, isNull, lte } from "drizzle-orm";
import { getDb, schema } from "./db";
import { MetaClient } from "./meta";
import { planNextRepeat } from "./schedule";
import { renderPostText } from "./text";

type PostRow = typeof schema.posts.$inferSelect;

// Robô publicador: chamado em /api/cron pelo agendador externo gratuito
// (ex.: cron-job.org, a cada 1 min) ou pelo botão "Rodar robô agora".
// Publica posts vencidos, primeiro/segundo comentários e repetições.
// Ao final, registra a última execução em settings (robot_last_run) para o
// painel mostrar em Configurações — sem detalhes internos e sem segredos.
export type RobotResult = {
  published: number;
  failed: number;
  comments: number;
  secondComments: number;
  repeats: number;
  deleted: number;
  details: string[];
};

// Publica UM post agora (post + 1º comentário + planejamento da repetição),
// atualizando status/erro no banco e os contadores de `result`. É a mesma
// lógica usada pelo robô (posts vencidos) e pelo "Publicar Agora" do painel
// (publishPostsNow) — assim os dois caminhos nunca divergem.
async function publishOnePost(db: ReturnType<typeof getDb>, post: PostRow, meta: MetaClient, now: Date, result: RobotResult): Promise<void> {
  const pageRows = await db.select().from(schema.pages).where(eq(schema.pages.id, post.pageId)).limit(1);
  const page = pageRows[0];
  if (!page?.pageToken) {
    await db.update(schema.posts)
      .set({ status: "falha", error: "Página sem token salvo. Reconecte a Página em Contas Conectadas." })
      .where(eq(schema.posts.id, post.id));
    result.failed++;
    result.details.push(`Post ${post.id}: página sem token.`);
    return;
  }
  {
    try {
      const media = (post.mediaUrls || []) as string[];
      const videos = media.filter((u) => /\.(mp4|mov|webm)(\?|$)/i.test(u));
      const images = media.filter((u) => !/\.(mp4|mov|webm)(\?|$)/i.test(u));
      // Spintax e variáveis {nome}/{primeiro_nome} resolvidos na publicação.
      const message = renderPostText(post.message, page.name);
      let fbId: string;
      if (post.postType === "reels" && videos.length) {
        fbId = await meta.publishVideo(page.fbPageId, page.pageToken, { videoUrl: videos[0], description: message });
      } else if (images.length) {
        fbId = await meta.publishPhotoPost(page.fbPageId, page.pageToken, { message, imageUrls: images });
      } else if (videos.length) {
        fbId = await meta.publishVideo(page.fbPageId, page.pageToken, { videoUrl: videos[0], description: message });
      } else {
        fbId = await meta.publishFeed(page.fbPageId, page.pageToken, { message, link: post.link || undefined });
      }

      let firstDone = false;
      if (post.firstComment) {
        try {
          await meta.comment(fbId, page.pageToken, { message: renderPostText(post.firstComment, page.name), imageUrl: post.firstCommentImage || undefined });
          firstDone = true;
          result.comments++;
        } catch (e: any) {
          result.details.push(`Post ${post.id}: publicado, mas o 1º comentário falhou (${e.message}).`);
        }
      }

      await db.update(schema.posts)
        .set({ status: "publicado", fbPostId: fbId, publishedAt: now, firstCommentDone: firstDone, error: null })
        .where(eq(schema.posts.id, post.id));
      result.published++;
      result.details.push(`Post ${post.id} publicado na página ${page.name} (${fbId}).`);

      // Repetição: agenda a próxima cópia; opcionalmente apaga o post anterior do Facebook.
      const next = planNextRepeat({ scheduledAt: post.scheduledAt, everyDays: post.repeatEveryDays, until: post.repeatUntil });
      if (next) {
        if (post.deleteAfterRepeat) {
          try { await meta.deletePost(fbId, page.pageToken); } catch { /* melhor esforço */ }
        }
        await db.insert(schema.posts).values({
          pageId: post.pageId,
          message: post.message,
          link: post.link,
          mediaUrls: media,
          postType: post.postType,
          scheduledAt: next,
          status: "agendado",
          firstComment: post.firstComment,
          firstCommentImage: post.firstCommentImage,
          secondComment: post.secondComment,
          secondCommentAt: post.secondComment && post.secondCommentAt
            ? new Date(post.secondCommentAt.getTime() + (next.getTime() - post.scheduledAt.getTime()))
            : null,
          repeatEveryDays: post.repeatEveryDays,
          repeatUntil: post.repeatUntil,
          deleteAfterRepeat: post.deleteAfterRepeat,
          batchId: post.batchId,
          deleteAt: post.deleteAt
            ? new Date(post.deleteAt.getTime() + (next.getTime() - post.scheduledAt.getTime()))
            : null,
          parentId: post.parentId ?? post.id,
        });
        result.repeats++;
      }
    } catch (e: any) {
      await db.update(schema.posts)
        .set({ status: "falha", error: e?.message || "Erro ao publicar." })
        .where(eq(schema.posts.id, post.id));
      result.failed++;
      result.details.push(`Post ${post.id} falhou: ${e?.message}`);
    }
  }
}

export type PublishNowResult = {
  published: number;
  failed: number;
  // Não publicados nesta chamada (orçamento de tempo esgotado ou já fora da
  // fila): continuam "agendado" e vencidos/agendados para o robô publicar.
  pending: number;
  comments: number;
  details: string[];
};

// Publicação imediata dos posts recém-criados pelo botão "Publicar Agora":
// publica na mesma requisição, NA ORDEM DOS IDS recebidos (a ordem de
// seleção das páginas: nº 1 primeiro), reutilizando exatamente
// a lógica do robô (publishOnePost). Para não estourar o tempo da função,
// respeita um orçamento (budgetMs): esgotado o orçamento, para de começar
// posts novos e o restante fica para o robô (cron de 1 min / "Rodar robô
// agora") — o chamador avisa isso ao usuário. published + failed + pending
// sempre somam ids.length.
export async function publishPostsNow(
  ids: number[],
  opts: { meta?: MetaClient; now?: Date; budgetMs?: number; nowMs?: () => number } = {}
): Promise<PublishNowResult> {
  const out: PublishNowResult = { published: 0, failed: 0, pending: 0, comments: 0, details: [] };
  if (!ids.length) return out;
  const meta = opts.meta ?? new MetaClient();
  const now = opts.now ?? new Date();
  const nowMs = opts.nowMs ?? (() => Date.now());
  const budgetMs = opts.budgetMs ?? 45_000;
  const deadline = nowMs() + budgetMs;
  const db = getDb();

  const found = await db
    .select()
    .from(schema.posts)
    .where(and(inArray(schema.posts.id, ids), eq(schema.posts.status, "agendado")))
    .orderBy(asc(schema.posts.scheduledAt), asc(schema.posts.id));

  // ORDEM DE POSTAGEM (igual ao SocialSuite): quem manda é a ordem dos
  // ids recebidos — ela nasce da ordem dos cliques no seletor de páginas
  // (nº 1 posta primeiro, nº 2 em seguida...) e a criação grava os posts
  // nessa mesma ordem. Ordenar só pelo horário perderia a ordem quando
  // vários posts têm o mesmo scheduledAt (Publicar Agora sem intervalo,
  // horários explícitos iguais, rota mobile), porque o banco não garante
  // ordem entre horários empatados. Então reordenamos em memória pela
  // posição de cada id no array recebido.
  const position = new Map(ids.map((id, i) => [id, i]));
  const rows = [...found].sort(
    (a, b) => (position.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (position.get(b.id) ?? Number.MAX_SAFE_INTEGER)
  );

  const acc: RobotResult = { published: 0, failed: 0, comments: 0, secondComments: 0, repeats: 0, deleted: 0, details: out.details };
  let started = 0;
  for (const post of rows) {
    if (started > 0 && nowMs() >= deadline) break;
    started++;
    await publishOnePost(db, post, meta, now, acc);
  }
  out.published = acc.published;
  out.failed = acc.failed;
  out.comments = acc.comments;
  out.pending = ids.length - out.published - out.failed;
  return out;
}

export async function runRobot(meta = new MetaClient(), now = new Date()): Promise<RobotResult> {
  const db = getDb();
  const result: RobotResult = { published: 0, failed: 0, comments: 0, secondComments: 0, repeats: 0, deleted: 0, details: [] };

  // Tudo que está vencido entra, um post por página por vez (sem trava de
  // lote), do mais antigo para o mais novo — com o limite da rodada, o que
  // não couber sai na próxima execução (o cron roda a cada 1 min).
  // Desempate pelo id (ordem de criação): posts do mesmo lote com o MESMO
  // horário (ex.: todas as páginas na hora exata) saem na ordem de seleção
  // das páginas — o nº 1 primeiro — em vez de uma ordem qualquer do banco.
  const due = await db
    .select()
    .from(schema.posts)
    .where(and(eq(schema.posts.status, "agendado"), lte(schema.posts.scheduledAt, now)))
    .orderBy(asc(schema.posts.scheduledAt), asc(schema.posts.id))
    .limit(20);

  for (const post of due) {
    await publishOnePost(db, post, meta, now, result);
  }

  // Segundos comentários vencidos
  const dueSecond = await db
    .select()
    .from(schema.posts)
    .where(and(
      eq(schema.posts.status, "publicado"),
      eq(schema.posts.secondCommentDone, false),
      lte(schema.posts.secondCommentAt, now)
    ))
    .limit(20);
  for (const post of dueSecond) {
    if (!post.secondComment || !post.fbPostId) continue;
    const pageRows = await db.select().from(schema.pages).where(eq(schema.pages.id, post.pageId)).limit(1);
    const page = pageRows[0];
    if (!page?.pageToken) continue;
    try {
      await meta.comment(post.fbPostId, page.pageToken, { message: renderPostText(post.secondComment, page.name) });
      await db.update(schema.posts).set({ secondCommentDone: true }).where(eq(schema.posts.id, post.id));
      result.secondComments++;
    } catch (e: any) {
      result.details.push(`Post ${post.id}: 2º comentário falhou (${e?.message}).`);
    }
  }

  // Exclusões programadas vencidas (melhor esforço: erro registra e segue)
  const dueDelete = await db
    .select()
    .from(schema.posts)
    .where(and(
      eq(schema.posts.status, "publicado"),
      lte(schema.posts.deleteAt, now),
      isNull(schema.posts.deletedAt)
    ))
    .limit(20);
  for (const post of dueDelete) {
    if (!post.fbPostId) continue;
    const pageRows = await db.select().from(schema.pages).where(eq(schema.pages.id, post.pageId)).limit(1);
    const page = pageRows[0];
    if (!page?.pageToken) continue;
    try {
      await meta.deletePost(post.fbPostId, page.pageToken);
      await db.update(schema.posts).set({ deletedAt: now }).where(eq(schema.posts.id, post.id));
      result.deleted++;
      result.details.push(`Post ${post.id} excluído do Facebook (exclusão programada).`);
    } catch (e: any) {
      result.details.push(`Post ${post.id}: exclusão programada falhou (${e?.message}).`);
    }
  }

  // Registra a última execução para o painel (Configurações → Robô
  // automático). Só contadores e o horário — nunca segredos. Se o registro
  // falhar, a execução do robô não é afetada.
  try {
    const { setSetting } = await import("./settings");
    await setSetting("robot_last_run", JSON.stringify({
      at: now.toISOString(),
      published: result.published,
      failed: result.failed,
      comments: result.comments,
      secondComments: result.secondComments,
      repeats: result.repeats,
      deleted: result.deleted,
    }));
  } catch { /* registro é melhor esforço */ }

  return result;
}
