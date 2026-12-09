import { eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireAuth } from "@/lib/auth";

// Remove UMA conta conectada (desconectar um perfil) e as Páginas que estão
// ligadas a ela. Uma Página também administrada por outro perfil fica com o
// account_id do perfil que a importou por último — remover um perfil antigo
// não apaga a Página que outro perfil já assumiu. Os posts já publicados
// no Facebook NÃO são apagados (isto só limpa o painel).
export async function POST(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const body = await req.json().catch(() => ({}));
  const accountId = Number(body.accountId);
  if (!accountId) {
    return Response.json({ ok: false, error: "Conta inválida." }, { status: 400 });
  }
  const db = getDb();
  const ownPages = await db
    .select({ id: schema.pages.id })
    .from(schema.pages)
    .where(eq(schema.pages.accountId, accountId));
  const pageIds = ownPages.map((p) => p.id);
  if (pageIds.length) {
    await db.delete(schema.pageGroupPages).where(inArray(schema.pageGroupPages.pageId, pageIds));
    await db.delete(schema.scheduleGrids).where(inArray(schema.scheduleGrids.pageId, pageIds));
    await db.delete(schema.inboxItems).where(inArray(schema.inboxItems.pageId, pageIds));
    await db.delete(schema.posts).where(inArray(schema.posts.pageId, pageIds));
    await db.delete(schema.pages).where(inArray(schema.pages.id, pageIds));
  }
  await db.delete(schema.accounts).where(eq(schema.accounts.id, accountId));
  return Response.json({ ok: true, removedPages: pageIds.length });
}
