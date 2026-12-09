import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireAuth } from "@/lib/auth";

export async function GET() {
  const denied = await requireAuth();
  if (denied) return denied;
  const db = getDb();
  const groups = await db.select().from(schema.pageGroups);
  const links = await db.select().from(schema.pageGroupPages);
  return Response.json({
    ok: true,
    groups: groups.map((g) => ({ ...g, pageIds: links.filter((l) => l.groupId === g.id).map((l) => l.pageId) })),
  });
}

export async function POST(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const body = await req.json().catch(() => ({}));
  const db = getDb();
  if (body.id && body.pageIds) {
    await db.delete(schema.pageGroupPages).where(eq(schema.pageGroupPages.groupId, Number(body.id)));
    for (const pid of body.pageIds as number[]) {
      await db.insert(schema.pageGroupPages).values({ groupId: Number(body.id), pageId: Number(pid) });
    }
    if (body.name) await db.update(schema.pageGroups).set({ name: String(body.name) }).where(eq(schema.pageGroups.id, Number(body.id)));
    return Response.json({ ok: true });
  }
  if (body.deleteId) {
    await db.delete(schema.pageGroupPages).where(eq(schema.pageGroupPages.groupId, Number(body.deleteId)));
    await db.delete(schema.pageGroups).where(eq(schema.pageGroups.id, Number(body.deleteId)));
    return Response.json({ ok: true });
  }
  const [g] = await db.insert(schema.pageGroups).values({ name: String(body.name || "Novo conjunto") }).returning();
  for (const pid of (body.pageIds as number[]) || []) {
    await db.insert(schema.pageGroupPages).values({ groupId: g.id, pageId: Number(pid) });
  }
  return Response.json({ ok: true, group: g });
}
