import { getDb, schema } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { MetaClient } from "@/lib/meta";

// Conecta uma Página manualmente: ID da Página + token da Página.
export async function POST(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const body = await req.json().catch(() => ({}));
  const fbPageId = String(body.fbPageId || "").trim();
  const pageToken = String(body.pageToken || "").trim();
  if (!fbPageId || !pageToken) {
    return Response.json({ ok: false, error: "Preencha o ID da Página e o token de acesso da Página." }, { status: 400 });
  }
  try {
    const meta = new MetaClient();
    const info = await meta.get(`/${fbPageId}`, pageToken, { fields: "id,name,category" });
    const db = getDb();
    const [page] = await db.insert(schema.pages).values({
      fbPageId, name: info.name || fbPageId, category: info.category || null, pageToken, active: true,
    }).onConflictDoUpdate({
      target: schema.pages.fbPageId,
      set: { name: info.name || fbPageId, category: info.category || null, pageToken, active: true },
    }).returning();
    return Response.json({ ok: true, page });
  } catch (e: any) {
    return Response.json({ ok: false, error: e?.message || "Não foi possível conectar a Página com esse token." }, { status: 400 });
  }
}
