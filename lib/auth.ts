import { cookies } from "next/headers";
import crypto from "crypto";
import { bearerToken, verifyMobileToken } from "./mobile-auth";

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

// ===== Autenticação de API (app de celular) =====
// Guarda reutilizável para as rotas que o app mobile consome: aceita TANTO
// o cookie de sessão do painel (mesma sessão de sempre, lido do cabeçalho
// Cookie da requisição) QUANTO o token mobile em
// "Authorization: Bearer <token>" (ver lib/mobile-auth.ts). As rotas do
// painel continuam usando requireAuth()/isAuthenticated() sem mudança.

export function cookieValue(req: Request, name: string): string | null {
  const header = req.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx < 0) continue;
    if (part.slice(0, idx).trim() === name) return decodeURIComponent(part.slice(idx + 1).trim());
  }
  return null;
}

export function isRequestAuthenticated(req: Request): boolean {
  if (!authEnabled()) return true; // sem senha definida, painel aberto (só dev local)
  if (cookieValue(req, SESSION_COOKIE) === sessionToken()) return true;
  const token = bearerToken(req);
  if (token && verifyMobileToken(token).valid) return true;
  return false;
}

export function requireApiAuth(req: Request): Response | null {
  if (isRequestAuthenticated(req)) return null;
  return Response.json(
    { ok: false, error: "Não autenticado. Faça login no app com a senha do painel." },
    { status: 401 }
  );
}

export function checkPassword(input: string): boolean {
  const senha = process.env.PAINEL_SENHA || "";
  if (!senha) return true;
  const a = Buffer.from(input);
  const b = Buffer.from(senha);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
