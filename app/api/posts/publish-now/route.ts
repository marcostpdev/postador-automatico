import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { getPublicationsPaused, planReschedule } from "@/lib/publications";
import { publishPostsNow } from "@/lib/robot";

// "Publicar agora" de um lote que já está na fila (agendado ou com
// falha), a partir do modal de editar/reagendar: a primeira página sai
// na hora, as demais mantêm o intervalo entre páginas a partir de
// agora e o robô publica nos horários. Primeiro comentário vai junto,
// pela mesma lógica do robô. Com a pausa global ligada, nada sai e
// nada é mexido.
export async function POST(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const body = await req.json().catch(() => ({}));
  const ids: number[] = Array.isArray(body.ids) ? body.ids.map(Number).filter(Boolean) : [];
  if (!ids.length) return Response.json({ ok: false, error: "Nenhum post selecionado." }, { status: 400 });
  if (await getPublicationsPaused()) {
    return Response.json({ ok: true, paused: true, published: 0, failed: 0, scheduledLater: 0, error: "Publicações pausadas no painel: nada foi publicado." });
  }
  const db = getDb();
  const posts: any[] = [];
  for (const id of ids) {
    const rows = await db.select().from(schema.posts).where(eq(schema.posts.id, id)).limit(1);
    const p = rows[0];
    if (p && (p.status === "agendado" || p.status === "falha")) posts.push(p);
  }
  if (!posts.length) return Response.json({ ok: false, error: "Nenhum post agendado ou com falha nesse lote." }, { status: 400 });
  posts.sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime() || a.id - b.id);
  const now = new Date();
  const plan = planReschedule(posts.map((p) => ({ ...p, scheduledAt: new Date(p.scheduledAt) })), now);
  for (const item of plan) {
    await db.update(schema.posts)
      .set({ scheduledAt: item.at, status: "agendado", error: null })
      .where(eq(schema.posts.id, item.post.id));
  }
  // Só quem ficou vencido (a primeira página, e empates no mesmo
  // horário) sai agora; o resto espera o intervalo na fila.
  const immediateIds = plan.filter((i) => i.at.getTime() <= now.getTime() + 1000).map((i) => i.post.id);
  const r = await publishPostsNow(immediateIds, { budgetMs: 45_000 });
  return Response.json({
    ok: true, paused: r.paused, published: r.published, failed: r.failed,
    pending: r.pending, scheduledLater: plan.length - immediateIds.length,
    details: r.details,
  });
}
