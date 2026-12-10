import { desc } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireApiAuth } from "@/lib/auth";
import { computeDashboardStats } from "@/lib/dashboard";

// Dashboard do app: os MESMOS números da Dashboard do painel (a conta é
// feita por lib/dashboard.ts, compartilhada). Responde só os 6 cartões.
export async function GET(req: Request) {
  const denied = requireApiAuth(req);
  if (denied) return denied;
  const db = getDb();
  const [posts, pages, rules] = await Promise.all([
    db.select({ status: schema.posts.status }).from(schema.posts).orderBy(desc(schema.posts.scheduledAt)).limit(500),
    db.select({ active: schema.pages.active }).from(schema.pages),
    db.select({ dmsSentCount: schema.autoRules.dmsSentCount, publicRepliesCount: schema.autoRules.publicRepliesCount }).from(schema.autoRules),
  ]);
  const stats = computeDashboardStats({ posts, pages, rules });
  return Response.json({ ok: true, stats });
}
