import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireAuth } from "@/lib/auth";

export async function POST(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const body = await req.json().catch(() => ({}));
  const db = getDb();
  const active = !!body.active;
  if (body.all === true) {
    await db.update(schema.pages).set({ active });
    return Response.json({ ok: true });
  }
  const id = Number(body.id);
  if (!id) return Response.json({ ok: false, error: "Página inválida." }, { status: 400 });
  await db.update(schema.pages).set({ active }).where(eq(schema.pages.id, id));
  return Response.json({ ok: true });
}
