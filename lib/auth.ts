import { cookies } from "next/headers";
import crypto from "crypto";

// Proteção simples: senha única do painel (PAINEL_SENHA) + cookie de sessão.
export const SESSION_COOKIE = "postador_sessao";

export function sessionToken(): string {
  const senha = process.env.PAINEL_SENHA || "";
  return crypto.createHmac("sha256", "postador-v1").update(senha).digest("hex");
}

export function authEnabled(): boolean {
  return !!process.env.PAINEL_SENHA;
}

export async function isAuthenticated(): Promise<boolean> {
  if (!authEnabled()) return true; // sem senha definida, painel aberto (só dev local)
  const c = await cookies();
  return c.get(SESSION_COOKIE)?.value === sessionToken();
}

export async function requireAuth(): Promise<Response | null> {
  if (await isAuthenticated()) return null;
  return Response.json({ ok: false, error: "Não autenticado. Faça login no painel." }, { status: 401 });
}

export function checkPassword(input: string): boolean {
  const senha = process.env.PAINEL_SENHA || "";
  if (!senha) return true;
  const a = Buffer.from(input);
  const b = Buffer.from(senha);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
