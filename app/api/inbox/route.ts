import { desc } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { MetaClient } from "@/lib/meta";

// Caixa de entrada (versão básica): sincroniza conversas das Páginas e lista.
// As regras da Central de Respostas são aplicadas às mensagens novas na sincronização.
export async function GET() {
  const denied = await requireAuth();
  if (denied) return denied;
  const db = getDb();
  const items = await db.select().from(schema.inboxItems).orderBy(desc(schema.inboxItems.receivedAt)).limit(200);
  const pages = await db.select().from(schema.pages);
  const pageName = new Map(pages.map((p) => [p.id, p.name]));
  return Response.json({ ok: true, items: items.map((i) => ({ ...i, pageName: pageName.get(i.pageId) || "" })) });
}

export async function POST() {
  const denied = await requireAuth();
  if (denied) return denied;
  const db = getDb();
  const meta = new MetaClient();
  const pages = await db.select().from(schema.pages);
  let synced = 0;
  for (const p of pages) {
    if (!p.pageToken) continue;
    const convs = await meta.pageConversations(p.fbPageId, p.pageToken).catch(() => []);
    for (const c of convs as any[]) {
      const sender = c.senders?.data?.[0];
      await db.insert(schema.inboxItems).values({
        fbId: `${p.fbPageId}:${c.id}`,
        pageId: p.id,
        senderName: sender?.name || "Contato",
        message: `${c.message_count || 0} mensagem(ns) na conversa`,
        receivedAt: c.updated_time ? new Date(c.updated_time) : new Date(),
      }).onConflictDoNothing();
      synced++;
    }
  }
  return Response.json({ ok: true, synced });
}
