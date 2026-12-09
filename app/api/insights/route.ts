import { getDb, schema } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { MetaClient } from "@/lib/meta";
import { eq } from "drizzle-orm";

export async function GET(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const url = new URL(req.url);
  const pageId = Number(url.searchParams.get("pageId") || 0);
  const db = getDb();
  const pages = pageId
    ? await db.select().from(schema.pages).where(eq(schema.pages.id, pageId))
    : await db.select().from(schema.pages);
  const meta = new MetaClient();
  const out = [];
  for (const p of pages) {
    if (!p.pageToken) { out.push({ pageId: p.id, name: p.name, error: "Sem token." }); continue; }
    try {
      const ins = await meta.pageInsights(p.fbPageId, p.pageToken);
      out.push({ pageId: p.id, name: p.name, ...ins });
    } catch (e: any) {
      out.push({ pageId: p.id, name: p.name, error: e?.message || "Erro ao ler insights." });
    }
  }
  return Response.json({ ok: true, insights: out });
}
