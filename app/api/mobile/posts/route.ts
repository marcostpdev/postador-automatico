import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireApiAuth } from "@/lib/auth";
import { publishPostsNow } from "@/lib/robot";
import { parsePanelDateTime, pastScheduleError } from "@/lib/datetime";

// Fila e criação de posts para o app de celular (Fase 1).
// GET: lista os posts (mais recentes primeiro), com filtro opcional
// ?status=agendado|publicado|falha. POST: cria um post único (várias
// páginas, legenda, mídias já enviadas, 1º comentário) para "Publicar
// Agora" ou para um horário — mesma tabela e mesmo robô do painel.

// "Publicar Agora" publica de verdade dentro desta requisição.
export const maxDuration = 60;

export async function GET(req: Request) {
  const denied = requireApiAuth(req);
  if (denied) return denied;
  const status = new URL(req.url).searchParams.get("status") || "";
  const db = getDb();
  const base = db.select().from(schema.posts);
  const rows = await (["agendado", "publicado", "falha"].includes(status)
    ? base.where(eq(schema.posts.status, status))
    : base
  ).orderBy(desc(schema.posts.scheduledAt)).limit(200);
  const pages = await db.select({ id: schema.pages.id, name: schema.pages.name }).from(schema.pages);
  const pageName = new Map(pages.map((p) => [p.id, p.name]));
  return Response.json({
    ok: true,
    posts: rows.map((p) => ({
      id: p.id,
      pageId: p.pageId,
      pageName: pageName.get(p.pageId) || `#${p.pageId}`,
      message: p.message,
      link: p.link,
      mediaUrls: p.mediaUrls,
      postType: p.postType,
      status: p.status,
      scheduledAt: p.scheduledAt,
      publishedAt: p.publishedAt,
      fbPostId: p.fbPostId,
      error: p.error,
      firstComment: p.firstComment,
      createdAt: p.createdAt,
    })),
  });
}

export async function POST(req: Request) {
  const denied = requireApiAuth(req);
  if (denied) return denied;
  const body = await req.json().catch(() => ({}));
  const pageIds: number[] = Array.isArray(body.pageIds) ? body.pageIds.map(Number).filter(Boolean) : [];
  if (!pageIds.length) return Response.json({ ok: false, error: "Escolha pelo menos uma Página." }, { status: 400 });

  const message = String(body.message || "");
  const mediaUrls: string[] = Array.isArray(body.mediaUrls) ? body.mediaUrls.map(String).slice(0, 10) : [];
  const link = body.link ? String(body.link) : null;
  if (!message && !mediaUrls.length && !link) {
    return Response.json({ ok: false, error: "Escreva um texto, um link ou adicione mídia." }, { status: 400 });
  }
  const firstComment = body.firstComment ? String(body.firstComment) : null;
  const postType = ["feed", "reels", "story"].includes(body.postType) ? body.postType : "feed";
  const publishNow = body.publishNow === true;

  let scheduledAt = new Date();
  if (!publishNow) {
    const d = parsePanelDateTime(body.scheduledAt);
    if (!d) {
      return Response.json({ ok: false, error: "Defina o horário do post." }, { status: 400 });
    }
    const err = pastScheduleError(d);
    if (err) return Response.json({ ok: false, error: err }, { status: 400 });
    scheduledAt = d;
  }

  const db = getDb();
  const batchId = `lote-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const created: number[] = [];
  for (const pageId of pageIds) {
    const [row] = await db.insert(schema.posts).values({
      pageId,
      message,
      link,
      mediaUrls,
      postType,
      scheduledAt,
      status: "agendado",
      batchId,
      firstComment,
    }).returning();
    created.push(row.id);
  }

  // "Publicar Agora": publica nesta requisição, igual ao painel. Se algo
  // ficar pendente (tempo da função), o robô pega no próximo ciclo.
  let publishNowSummary: { published: number; failed: number; pending: number } | null = null;
  if (publishNow && created.length) {
    try {
      const r = await publishPostsNow(created, { budgetMs: 45_000 });
      publishNowSummary = { published: r.published, failed: r.failed, pending: r.pending };
    } catch {
      publishNowSummary = { published: 0, failed: 0, pending: created.length };
    }
  }
  return Response.json({ ok: true, created, batchId, ...(publishNowSummary ? { publishNow: publishNowSummary } : {}) });
}
