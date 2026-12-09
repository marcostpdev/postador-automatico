import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { generateCode, isValidHttpUrl } from "@/lib/shorten";

export async function GET() {
  const denied = await requireAuth();
  if (denied) return denied;
  const db = getDb();
  const links = await db.select().from(schema.shortLinks);
  return Response.json({ ok: true, links });
}

export async function POST(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const body = await req.json().catch(() => ({}));
  const db = getDb();
  if (body.deleteId) {
    await db.delete(schema.shortLinks).where(eq(schema.shortLinks.id, Number(body.deleteId)));
    return Response.json({ ok: true });
  }
  const url = String(body.url || "").trim();
  if (!isValidHttpUrl(url)) return Response.json({ ok: false, error: "Cole uma URL válida (começando com http:// ou https://)." }, { status: 400 });
  for (let i = 0; i < 5; i++) {
    const code = generateCode();
    try {
      const [link] = await db.insert(schema.shortLinks).values({ code, url }).returning();
      return Response.json({ ok: true, link });
    } catch { /* código repetido: tenta outro */ }
  }
  return Response.json({ ok: false, error: "Não foi possível gerar o código. Tente de novo." }, { status: 500 });
}
