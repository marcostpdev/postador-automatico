import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireAuth } from "@/lib/auth";

export function sanitizeSlots(raw: any): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const k of Object.keys(raw)) {
    if (!["0","1","2","3","4","5","6"].includes(k)) continue;
    const arr = Array.isArray(raw[k]) ? raw[k] : [];
    const times = Array.from(new Set(arr.map((t: any) => String(t).trim()).filter((t: string) => /^\d{1,2}:\d{2}$/.test(t)))).sort();
    out[k] = times as string[];
  }
  return out;
}

export async function GET(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const url = new URL(req.url);
  const pageId = Number(url.searchParams.get("pageId") || 0);
  const db = getDb();
  const rows = pageId
    ? await db.select().from(schema.scheduleGrids).where(eq(schema.scheduleGrids.pageId, pageId)).orderBy(asc(schema.scheduleGrids.createdAt))
    : await db.select().from(schema.scheduleGrids).orderBy(asc(schema.scheduleGrids.createdAt));
  return Response.json({ ok: true, grids: rows });
}

export async function POST(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const body = await req.json().catch(() => ({}));
  const db = getDb();
  if (body.deleteId) {
    await db.delete(schema.scheduleGrids).where(eq(schema.scheduleGrids.id, Number(body.deleteId)));
    return Response.json({ ok: true });
  }
  if (body.id) {
    const set: Record<string, any> = {};
    if (body.name !== undefined) set.name = String(body.name);
    if (body.timezone !== undefined) set.timezone = String(body.timezone);
    if (body.slots !== undefined) set.slots = sanitizeSlots(body.slots);
    if (Object.keys(set).length) await db.update(schema.scheduleGrids).set(set).where(eq(schema.scheduleGrids.id, Number(body.id)));
    return Response.json({ ok: true });
  }
  const pageId = Number(body.pageId);
  if (!pageId) return Response.json({ ok: false, error: "Página inválida." }, { status: 400 });
  const [grid] = await db.insert(schema.scheduleGrids).values({
    pageId,
    name: String(body.name || "Nova grade"),
    timezone: body.timezone ? String(body.timezone) : "America/Sao_Paulo",
    slots: sanitizeSlots(body.slots),
  }).returning();
  return Response.json({ ok: true, grid });
}
