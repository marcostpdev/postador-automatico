import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { parsePanelDateTime, pastScheduleError } from "@/lib/datetime";

export async function POST(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const body = await req.json().catch(() => ({}));
  const ids: number[] = Array.isArray(body.ids) ? body.ids.map(Number).filter(Boolean) : [];
  if (!ids.length) return Response.json({ ok: false, error: "Nenhum post selecionado." }, { status: 400 });
  // Reagendar: horário sem fuso é Brasília e horário vencido é recusado
  // antes de mexer em qualquer post.
  let newWhen: Date | null = null;
  if (body.scheduledAt !== undefined && body.scheduledAt !== null) {
    newWhen = parsePanelDateTime(body.scheduledAt);
    if (!newWhen) return Response.json({ ok: false, error: "Horário inválido. Confira a data e a hora." }, { status: 400 });
    const err = pastScheduleError(newWhen);
    if (err) return Response.json({ ok: false, error: err }, { status: 400 });
  }
  const db = getDb();
  let updated = 0;
  for (const id of ids) {
    const rows = await db.select().from(schema.posts).where(eq(schema.posts.id, id)).limit(1);
    const p = rows[0];
    if (!p) continue;
    const set: Record<string, any> = {};
    if (p.status !== "publicado") {
      if (body.message !== undefined) set.message = String(body.message);
      if (body.firstComment !== undefined) set.firstComment = body.firstComment ? String(body.firstComment) : null;
    }
    if (newWhen && (p.status === "agendado" || p.status === "falha")) {
      set.scheduledAt = newWhen; set.status = "agendado"; set.error = null;
    }
    if (Object.keys(set).length) {
      await db.update(schema.posts).set(set).where(eq(schema.posts.id, id));
      updated++;
    }
  }
  return Response.json({ ok: true, updated });
}
