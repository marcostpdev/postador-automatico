import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireAuth } from "@/lib/auth";

export async function GET() {
  const denied = await requireAuth();
  if (denied) return denied;
  const db = getDb();
  const rules = await db.select().from(schema.autoRules);
  return Response.json({ ok: true, rules });
}

export async function POST(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const body = await req.json().catch(() => ({}));
  const db = getDb();
  if (body.deleteId) {
    await db.delete(schema.autoRules).where(eq(schema.autoRules.id, Number(body.deleteId)));
    return Response.json({ ok: true });
  }
  if (body.id && body.toggle !== undefined) {
    await db.update(schema.autoRules).set({ active: !!body.toggle }).where(eq(schema.autoRules.id, Number(body.id)));
    return Response.json({ ok: true });
  }
  if (!body.keyword || !body.reply) {
    return Response.json({ ok: false, error: "Preencha a palavra-chave e a resposta." }, { status: 400 });
  }
  const [rule] = await db.insert(schema.autoRules).values({
    pageId: body.pageId ? Number(body.pageId) : null,
    keyword: String(body.keyword), reply: String(body.reply), active: true,
  }).returning();
  return Response.json({ ok: true, rule });
}
