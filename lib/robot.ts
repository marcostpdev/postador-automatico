import { and, asc, eq, gte, inArray, isNotNull, isNull, lte } from "drizzle-orm";
import { getDb, schema } from "./db";
import { MetaClient } from "./meta";
import { getPublicationsPaused } from "./publications";
import { planNextRepeat } from "./schedule";
import { renderPostText } from "./text";
import { ensurePostCommentColumns } from "./ensure-schema";
import {
  firstCommentDeleteAt, firstCommentDueAt, firstCommentRetryDue,
  sanitizeCommentDelayMinutes,
} from "./first-comment";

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
  commentsDeleted: number;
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
      let commentError: string | null = null;
      let firstCommentId: string | null = null;
      const commentDelay = sanitizeCommentDelayMinutes(post.firstCommentDelayMinutes);
      const commentDueAt = post.firstComment ? firstCommentDueAt(now, commentDelay) : null;
      // Com atraso ("Atrasar comentário"), o 1º comentário NÃO sai junto:
      // fica pendente com o horário gravado e o robô publica quando vencer
      // (mesma fila de novas tentativas, com erro gravado se falhar).
      if (post.firstComment && commentDelay === 0) {
        try {
          firstCommentId = await meta.comment(fbId, page.pageToken, { message: renderPostText(post.firstComment, page.name), imageUrl: post.firstCommentImage || undefined });
          firstDone = true;
          result.comments++;
        } catch (e: any) {
          // O erro fica GRAVADO no post (visível no painel), nunca só no
          // resumo da execução — e o robô tenta de novo nas próximas rodadas.
          commentError = `1º comentário falhou: ${e?.message || "erro desconhecido"}`.slice(0, 500);
          result.details.push(`Post ${post.id}: publicado, mas o 1º comentário falhou (${e.message}).`);
        }
      }

      await db.update(schema.posts)
        .set({
          status: "publicado", fbPostId: fbId, publishedAt: now, firstCommentDone: firstDone, error: commentError,
          firstCommentAt: commentDueAt,
          firstCommentId,
          firstCommentDeleteAt: firstDone ? firstCommentDeleteAt(now, post.firstCommentDeleteAfterMinutes) : null,
        })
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
          firstCommentDelayMinutes: post.firstCommentDelayMinutes,
          firstCommentDeleteAfterMinutes: post.firstCommentDeleteAfterMinutes,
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
  // true quando nada saiu porque as publicações estão PAUSADAS no painel.
  paused: boolean;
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
  const out: PublishNowResult = { published: 0, failed: 0, pending: 0, comments: 0, paused: false, details: [] };
  if (!ids.length) return out;
  // Pausa global: com as publicações pausadas no painel, o "Publicar Agora"
  // também segura — nada sai, nada é tocado, tudo fica pendente na fila.
  if (await getPublicationsPaused()) {
    out.paused = true;
    out.pending = ids.length;
    out.details.push("Publicações pausadas no painel: nada foi publicado.");
    return out;
  }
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

  // ORDEM DE POSTAGEM: quem manda é a ordem dos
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

  await ensurePostCommentColumns();
  const acc: RobotResult = { published: 0, failed: 0, comments: 0, secondComments: 0, repeats: 0, deleted: 0, commentsDeleted: 0, details: out.details };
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
  await ensurePostCommentColumns();
  const result: RobotResult = { published: 0, failed: 0, comments: 0, secondComments: 0, repeats: 0, deleted: 0, commentsDeleted: 0, details: [] };

  // Pausa global das publicações: com a pausa ligada, posts vencidos NÃO
  // são publicados nesta rodada (ficam na fila até o usuário retomar).
  // Comentários pendentes, segundos comentários e exclusões programadas
  // continuam — são de posts que já estão no ar.
  const paused = await getPublicationsPaused();
  if (paused) {
    result.details.push("Publicações pausadas: posts vencidos não foram publicados nesta rodada.");
  }

  // Tudo que está vencido entra, um post por página por vez (sem trava de
  // lote), do mais antigo para o mais novo — com o limite da rodada, o que
  // não couber sai na próxima execução (o cron roda a cada 1 min).
  // Desempate pelo id (ordem de criação): posts do mesmo lote com o MESMO
  // horário (ex.: todas as páginas na hora exata) saem na ordem de seleção
  // das páginas — o nº 1 primeiro — em vez de uma ordem qualquer do banco.
  if (!paused) {
    const due = await db
      .select()
      .from(schema.posts)
      .where(and(eq(schema.posts.status, "agendado"), lte(schema.posts.scheduledAt, now)))
      .orderBy(asc(schema.posts.scheduledAt), asc(schema.posts.id))
      .limit(20);

    for (const post of due) {
      await publishOnePost(db, post, meta, now, result);
    }
  }

  // Primeiros comentários pendentes: se a tentativa junto ao post falhou
  // (queda, limite momentâneo da Meta etc.) ou o comentário tinha atraso
  // ("Atrasar comentário"), o robô publica/tenta de novo a cada rodada —
  // nunca antes do horário do atraso, e por até 24h depois dele. O
  // comentário nunca se perde em silêncio, e cada falha atualiza o erro
  // gravado no post.
  const pendingFirst = await db
    .select()
    .from(schema.posts)
    .where(and(
      eq(schema.posts.status, "publicado"),
      eq(schema.posts.firstCommentDone, false),
      isNotNull(schema.posts.fbPostId),
      isNotNull(schema.posts.firstComment),
      isNotNull(schema.posts.publishedAt),
      gte(schema.posts.publishedAt, new Date(now.getTime() - 8 * 24 * 60 * 60 * 1000))
    ))
    .orderBy(asc(schema.posts.publishedAt))
    .limit(50);
  let firstTried = 0;
  for (const post of pendingFirst) {
    if (firstTried >= 20) break;
    if (!post.firstComment?.trim() || !post.fbPostId) continue;
    if (!firstCommentRetryDue(post, now)) continue;
    firstTried++;
    const pageRows = await db.select().from(schema.pages).where(eq(schema.pages.id, post.pageId)).limit(1);
    const page = pageRows[0];
    if (!page?.pageToken) continue;
    try {
      const commentId = await meta.comment(post.fbPostId, page.pageToken, { message: renderPostText(post.firstComment, page.name), imageUrl: post.firstCommentImage || undefined });
      await db.update(schema.posts).set({
        firstCommentDone: true, error: null, firstCommentId: commentId,
        firstCommentDeleteAt: firstCommentDeleteAt(now, post.firstCommentDeleteAfterMinutes),
      }).where(eq(schema.posts.id, post.id));
      result.comments++;
      result.details.push(`Post ${post.id}: 1º comentário publicado na nova tentativa.`);
    } catch (e: any) {
      const msg = `1º comentário falhou: ${e?.message || "erro desconhecido"}`.slice(0, 500);
      await db.update(schema.posts).set({ error: msg }).where(eq(schema.posts.id, post.id));
      result.details.push(`Post ${post.id}: nova tentativa do 1º comentário falhou (${e?.message}).`);
    }
  }

  // Exclusão programada do 1º comentário ("Deletar às"): apaga só o
  // comentário no Facebook, o post fica. Melhor esforço, com registro.
  const dueCommentDelete = await db
    .select()
    .from(schema.posts)
    .where(and(
      eq(schema.posts.status, "publicado"),
      isNotNull(schema.posts.firstCommentId),
      lte(schema.posts.firstCommentDeleteAt, now),
      isNull(schema.posts.firstCommentDeletedAt)
    ))
    .limit(20);
  for (const post of dueCommentDelete) {
    if (!post.firstCommentId) continue;
    const pageRows = await db.select().from(schema.pages).where(eq(schema.pages.id, post.pageId)).limit(1);
    const page = pageRows[0];
    if (!page?.pageToken) continue;
    try {
      await meta.deleteComment(post.firstCommentId, page.pageToken);
      await db.update(schema.posts).set({ firstCommentDeletedAt: now }).where(eq(schema.posts.id, post.id));
      result.commentsDeleted++;
      result.details.push(`Post ${post.id}: 1º comentário excluído do Facebook (exclusão programada).`);
    } catch (e: any) {
      result.details.push(`Post ${post.id}: exclusão do 1º comentário falhou (${e?.message}).`);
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
      commentsDeleted: result.commentsDeleted,
      paused,
    }));
  } catch { /* registro é melhor esforço */ }

  return result;
}
