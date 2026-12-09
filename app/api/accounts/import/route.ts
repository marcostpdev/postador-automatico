import { getDb, schema } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { getMetaCredentials } from "@/lib/settings";
import { MetaClient } from "@/lib/meta";

// Importa as Páginas a partir de um token de usuário.
// Tenta trocar por token de longa duração; se a troca falhar, usa o token
// colado mesmo assim e avisa (lição da correção do Space).
export async function POST(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const body = await req.json().catch(() => ({}));
  const userToken = String(body.userToken || "").trim();
  const accountName = String(body.name || "").trim() || "Minha conta";
  if (!userToken) {
    return Response.json({ ok: false, error: "Cole o token de usuário gerado no Graph API Explorer." }, { status: 400 });
  }
  const meta = new MetaClient();
  const warnings: string[] = [];
  let tokenToUse = userToken;
  try {
    const { appId, appSecret } = await getMetaCredentials();
    if (appId && appSecret) {
      try {
        tokenToUse = await meta.exchangeLongLivedToken(appId, appSecret, userToken);
      } catch (e: any) {
        warnings.push(`Não foi possível trocar pelo token de longa duração (${e.message}). Importei com o token colado — ele pode expirar em poucas horas.`);
      }
    } else {
      warnings.push("App ID/Secret não salvos: importei com o token colado, sem troca por longa duração.");
    }
    const me = await meta.me(tokenToUse).catch(() => null);
    const imported = await meta.importPages(tokenToUse);
    if (!imported.length) {
      return Response.json({ ok: false, error: "Nenhuma Página encontrada para este token. Confira se o token tem a permissão pages_show_list e se você administra alguma Página." }, { status: 400 });
    }
    const db = getDb();
    const [account] = await db.insert(schema.accounts).values({
      name: accountName, fbUserId: me?.id || null, userToken, longToken: tokenToUse,
    }).returning();
    let count = 0;
    for (const p of imported) {
      await db.insert(schema.pages).values({
        fbPageId: p.id, name: p.name, category: p.category || null,
        pageToken: p.access_token, accountId: account.id, active: true,
      }).onConflictDoUpdate({
        target: schema.pages.fbPageId,
        set: { name: p.name, category: p.category || null, pageToken: p.access_token, accountId: account.id, active: true },
      });
      count++;
    }
    return Response.json({ ok: true, imported: count, accountId: account.id, warnings });
  } catch (e: any) {
    return Response.json({ ok: false, error: e?.message || "Erro ao importar as Páginas." }, { status: 400 });
  }
}
