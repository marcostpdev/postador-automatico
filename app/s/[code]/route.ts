import { eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";

export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  try {
    const db = getDb();
    const rows = await db.select().from(schema.shortLinks).where(eq(schema.shortLinks.code, code)).limit(1);
    if (!rows[0]) return new Response("Link não encontrado.", { status: 404 });
    await db.update(schema.shortLinks)
      .set({ clicks: sql`${schema.shortLinks.clicks} + 1` })
      .where(eq(schema.shortLinks.code, code));
    return Response.redirect(rows[0].url, 302);
  } catch {
    return new Response("Link indisponível no momento.", { status: 500 });
  }
}
