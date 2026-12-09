import { requireAuth } from "@/lib/auth";
import { importAccountWithToken } from "@/lib/import-account";

// Importa as Páginas a partir de um token de usuário colado. A lógica de
// importação (troca por longa duração com reserva, conta pelo ID do perfil,
// Páginas únicas pelo ID) vive em lib/import-account.ts e é a mesma usada
// pelo login OAuth ("Adicionar conta com Facebook").
export async function POST(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const body = await req.json().catch(() => ({}));
  const userToken = String(body.userToken || "").trim();
  const accountName = String(body.name || "").trim();
  if (!userToken) {
    return Response.json({ ok: false, error: "Cole o token de usuário gerado no Graph API Explorer." }, { status: 400 });
  }
  try {
    const r = await importAccountWithToken({ userToken, accountName });
    return Response.json({ ok: true, imported: r.imported, accountId: r.accountId, warnings: r.warnings });
  } catch (e: any) {
    return Response.json({ ok: false, error: e?.message || "Erro ao importar as Páginas." }, { status: 400 });
  }
}
