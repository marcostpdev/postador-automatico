import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { getSetting, setSetting } from "@/lib/settings";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const pub = url.searchParams.get("public") === "1";
  if (!pub) { const denied = await requireAuth(); if (denied) return denied; }
  const db = getDb();
  const links = await db.select().from(schema.bioLinks).orderBy(asc(schema.bioLinks.position));
  const title = await getSetting("bio_title");
  const description = await getSetting("bio_description");
  const photo = await getSetting("bio_photo");
  const colorPrimary = (await getSetting("bio_color_primary")) || "#625fff";
  const colorBg = (await getSetting("bio_color_bg")) || "#0e0b1e";
  const slug = await getSetting("bio_slug");
  return Response.json({
    ok: true, title, description, photo, colorPrimary, colorBg, slug,
    profile: { title, description, photo, colorPrimary, colorBg, slug },
    links: pub ? links.filter((l) => l.active) : links,
  });
}

export async function POST(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const body = await req.json().catch(() => ({}));
  const db = getDb();
  if (body.profile) {
    const p = body.profile;
    if (p.title !== undefined) await setSetting("bio_title", String(p.title||""));
    if (p.description !== undefined) await setSetting("bio_description", String(p.description||""));
    if (p.photo !== undefined) await setSetting("bio_photo", String(p.photo||""));
    if (p.colorPrimary !== undefined) await setSetting("bio_color_primary", String(p.colorPrimary||"#625fff"));
    if (p.colorBg !== undefined) await setSetting("bio_color_bg", String(p.colorBg||"#0e0b1e"));
    if (p.slug !== undefined) await setSetting("bio_slug", String(p.slug||""));
    return Response.json({ ok: true });
  }
  if (body.deleteId) {
    await db.delete(schema.bioLinks).where(eq(schema.bioLinks.id, Number(body.deleteId)));
    return Response.json({ ok: true });
  }
  if (body.id && body.toggle !== undefined) {
    await db.update(schema.bioLinks).set({ active: !!body.toggle }).where(eq(schema.bioLinks.id, Number(body.id)));
    return Response.json({ ok: true });
  }
  if (body.id && (body.title !== undefined || body.url !== undefined)) {
    if (!body.title || !body.url) return Response.json({ ok: false, error: "Preencha título e URL." }, { status: 400 });
    const [link] = await db.update(schema.bioLinks).set({ title: String(body.title), url: String(body.url) }).where(eq(schema.bioLinks.id, Number(body.id))).returning();
    return Response.json({ ok: true, link });
  }
  if (!body.title || !body.url) return Response.json({ ok: false, error: "Preencha título e URL." }, { status: 400 });
  const [link] = await db.insert(schema.bioLinks).values({
    title: String(body.title), url: String(body.url), position: Number(body.position || 0), active: true,
  }).returning();
  return Response.json({ ok: true, link });
}
