import { getDb, schema } from "@/lib/db";
import { requireApiAuth } from "@/lib/auth";

// Páginas conectadas para o app — SEM o token da Página (page_token nunca
// sai do servidor; o painel também nunca o exibe).
export async function GET(req: Request) {
  const denied = requireApiAuth(req);
  if (denied) return denied;
  const db = getDb();
  const pages = await db.select({
    id: schema.pages.id,
    fbPageId: schema.pages.fbPageId,
    name: schema.pages.name,
    category: schema.pages.category,
    active: schema.pages.active,
    accountId: schema.pages.accountId,
  }).from(schema.pages).orderBy(schema.pages.name);
  return Response.json({ ok: true, pages });
}
