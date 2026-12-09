import { and, eq, isNull, lte } from "drizzle-orm";
import { getDb, schema } from "./db";
import { MetaClient } from "./meta";
import { planNextRepeat } from "./schedule";
import { renderPostText } from "./text";

// Robô publicador: chamado em /api/cron pelo agendador externo gratuito
// (ex.: cron-job.org, a cada 5 min) ou pelo botão "Rodar robô agora".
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

export async function runRobot(meta = new MetaClient(), now = new Date()): Promise<RobotResult> {
  const db = getDb();
  const result: RobotResult = { published: 0, failed: 0, comments: 0, secondComments: 0, repeats: 0, deleted: 0, details: [] };

  const due = await db
    .select()
    .from(schema.posts)
    .where(and(eq(schema.posts.status, "agendado"), lte(schema.posts.scheduledAt, now)))
    .limit(20);

  for (const post of due) {
    const pageRows = await db.select().from(schema.pages).where(eq(schema.pages.id, post.pageId)).limit(1);
    const page = pageRows[0];
    if (!page?.pageToken) {
      await db.update(schema.posts)
        .set({ status: "falha", error: "Página sem token salvo. Reconecte a Página em Contas Conectadas." })
        .where(eq(schema.posts.id, post.id));
      result.failed++;
      result.details.push(`Post ${post.id}: página sem token.`);
      continue;
    }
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
