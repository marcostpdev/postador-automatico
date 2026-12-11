import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { parsePanelDateTime, pastScheduleError } from "@/lib/datetime";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await requireAuth();
  if (denied) return denied;
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const db = getDb();
  const set: Record<string, any> = {};
  if (body.scheduledAt) {
    const d = parsePanelDateTime(body.scheduledAt);
    if (!d) return Response.json({ ok: false, error: "Horário inválido. Confira a data e a hora." }, { status: 400 });
    const err = pastScheduleError(d);
    if (err) return Response.json({ ok: false, error: err }, { status: 400 });
    set.scheduledAt = d; set.status = "agendado"; set.error = null;
  }
  if (body.message !== undefined) set.message = String(body.message);
  if (body.status && ["agendado", "falha"].includes(body.status)) set.status = body.status;
  await db.update(schema.posts).set(set).where(eq(schema.posts.id, Number(id)));
  return Response.json({ ok: true });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await requireAuth();
  if (denied) return denied;
  const { id } = await params;
  const db = getDb();
  await db.delete(schema.posts).where(eq(schema.posts.id, Number(id)));
  return Response.json({ ok: true });
}
