import { requireAuth } from "@/lib/auth";
import { listAccountExpiries } from "@/lib/account-expiry";

// Só nome do perfil + expiração do acesso (nunca token/secret), para o
// banner de aviso do painel. Também dispara o preenchimento preguiçoso
// da data das contas conectadas antes desta função.
export async function GET() {
  const denied = await requireAuth();
  if (denied) return denied;
  const accounts = await listAccountExpiries().catch(() => []);
  return Response.json({ ok: true, accounts });
}
