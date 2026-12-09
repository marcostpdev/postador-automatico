import { desc } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { getSetting } from "@/lib/settings";
import { nextSlot } from "@/lib/schedule";

export async function GET() {
  const denied = await requireAuth();
  if (denied) return denied;
  const db = getDb();
  const rows = await db.select().from(schema.posts).orderBy(desc(schema.posts.scheduledAt)).limit(500);
  const pages = await db.select().from(schema.pages);
  const pageName = new Map(pages.map((p) => [p.id, p.name]));
  return Response.json({ ok: true, posts: rows.map((p) => ({ ...p, pageName: pageName.get(p.pageId) || `#${p.pageId}` })) });
}

// Cria posts: um único, em lote (várias páginas e/ou vários horários da grade).
export async function POST(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const body = await req.json().catch(() => ({}));
  const pageIds: number[] = Array.isArray(body.pageIds) ? body.pageIds.map(Number).filter(Boolean) : [];
  if (!pageIds.length) return Response.json({ ok: false, error: "Escolha pelo menos uma Página." }, { status: 400 });
  const message = String(body.message || "");
  const mediaUrls: string[] = Array.isArray(body.mediaUrls) ? body.mediaUrls.map(String).slice(0, 10) : [];
  if (!message && !mediaUrls.length && !body.link) {
    return Response.json({ ok: false, error: "Escreva um texto, um link ou adicione mídia." }, { status: 400 });
  }

  // Horários: lista explícita, ou grade de horários a partir de agora, ou um horário único.
  let times: Date[] = [];
  if (Array.isArray(body.scheduledTimes) && body.scheduledTimes.length) {
    times = body.scheduledTimes.map((t: string) => new Date(t)).filter((d: Date) => !isNaN(d.getTime()));
  } else if (body.useGrid) {
    const gridRaw = (await getSetting("schedule_grid")) || "09:00,12:30,19:00";
    const grid = gridRaw.split(",").map((s: string) => s.trim()).filter(Boolean);
    let cursor = new Date();
    const n = Math.max(1, Number(body.gridCount || 1));
    for (let i = 0; i < n; i++) { cursor = nextSlot(grid, cursor); times.push(new Date(cursor)); }
  } else if (body.scheduledAt) {
    times = [new Date(body.scheduledAt)];
  }
  if (!times.length) return Response.json({ ok: false, error: "Defina o horário do post." }, { status: 400 });

  const db = getDb();
  const created: number[] = [];
  for (const pageId of pageIds) {
    for (const t of times) {
      const secondAt = body.secondComment && body.secondCommentDelayMinutes
        ? new Date(t.getTime() + Number(body.secondCommentDelayMinutes) * 60000)
        : body.secondCommentAt ? new Date(body.secondCommentAt) : null;
      const [row] = await db.insert(schema.posts).values({
        pageId,
        message,
        link: body.link ? String(body.link) : null,
        mediaUrls,
        postType: ["feed", "reels", "story"].includes(body.postType) ? body.postType : "feed",
        scheduledAt: t,
        status: "agendado",
        firstComment: body.firstComment ? String(body.firstComment) : null,
        firstCommentImage: body.firstCommentImage ? String(body.firstCommentImage) : null,
        secondComment: body.secondComment ? String(body.secondComment) : null,
        secondCommentAt: secondAt,
        repeatEveryDays: body.repeatEveryDays ? Number(body.repeatEveryDays) : null,
        repeatUntil: body.repeatUntil ? new Date(body.repeatUntil) : null,
        deleteAfterRepeat: !!body.deleteAfterRepeat,
      }).returning();
      created.push(row.id);
    }
  }
  return Response.json({ ok: true, created });
}
