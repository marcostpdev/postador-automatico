import { inArray } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireAuth } from "@/lib/auth";

export async function POST(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const body = await req.json().catch(() => ({}));
  const ids: number[] = Array.isArray(body.ids) ? body.ids.map(Number).filter(Boolean) : [];
  if (!ids.length) return Response.json({ ok: false, error: "Nenhum post selecionado." }, { status: 400 });
  const db = getDb();
  await db.delete(schema.posts).where(inArray(schema.posts.id, ids));
  return Response.json({ ok: true, deleted: ids.length });
}
