import { desc } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { listAccountExpiries } from "@/lib/account-expiry";

export async function GET() {
  const denied = await requireAuth();
  if (denied) return denied;
  // Preenche (uma vez) a data de expiração das contas antigas via Meta.
  const expiries = await listAccountExpiries().catch(() => []);
  const byId = new Map(expiries.map((e) => [e.accountId, e]));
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
    accounts: accounts.map((a) => ({
      ...a,
      hasToken: !!a.hasToken,
      tokenExpiresAt: byId.get(a.id)?.tokenExpiresAt ?? null,
      tokenNeverExpires: byId.get(a.id)?.neverExpires ?? false,
      tokenExpiryStatus: byId.get(a.id)?.status ?? "sem-data",
      tokenDaysLeft: byId.get(a.id)?.daysLeft ?? null,
    })),
    pages,
  });
}
