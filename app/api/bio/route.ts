import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { getSetting } from "@/lib/settings";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const pub = url.searchParams.get("public") === "1";
  if (!pub) { const denied = await requireAuth(); if (denied) return denied; }
  const db = getDb();
  const links = await db.select().from(schema.bioLinks).orderBy(asc(schema.bioLinks.position));
  return Response.json({
    ok: true,
    title: await getSetting("bio_title"),
    description: await getSetting("bio_description"),
    links: pub ? links.filter((l) => l.active) : links,
  });
}

export async function POST(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const body = await req.json().catch(() => ({}));
  const db = getDb();
  if (body.deleteId) {
    await db.delete(schema.bioLinks).where(eq(schema.bioLinks.id, Number(body.deleteId)));
    return Response.json({ ok: true });
  }
  if (body.id && body.toggle !== undefined) {
    await db.update(schema.bioLinks).set({ active: !!body.toggle }).where(eq(schema.bioLinks.id, Number(body.id)));
    return Response.json({ ok: true });
  }
  if (!body.title || !body.url) return Response.json({ ok: false, error: "Preencha título e URL." }, { status: 400 });
  const [link] = await db.insert(schema.bioLinks).values({
    title: String(body.title), url: String(body.url), position: Number(body.position || 0), active: true,
  }).returning();
  return Response.json({ ok: true, link });
}
