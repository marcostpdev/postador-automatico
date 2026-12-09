import { desc } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireAuth } from "@/lib/auth";

export async function GET() {
  const denied = await requireAuth();
  if (denied) return denied;
  const db = getDb();
  const accounts = await db.select({
    id: schema.accounts.id, name: schema.accounts.name,
    fbUserId: schema.accounts.fbUserId, fbPictureUrl: schema.accounts.fbPictureUrl,
    createdAt: schema.accounts.createdAt,
    hasToken: schema.accounts.longToken,
  }).from(schema.accounts).orderBy(desc(schema.accounts.createdAt));
  const pages = await db.select().from(schema.pages).orderBy(schema.pages.name);
  return Response.json({
    ok: true,
    accounts: accounts.map((a) => ({ ...a, hasToken: !!a.hasToken })),
    pages,
  });
}
