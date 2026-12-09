import { cookies } from "next/headers";
import { checkPassword, SESSION_COOKIE, sessionToken } from "@/lib/auth";

export async function POST(req: Request) {
  const { senha } = await req.json().catch(() => ({}));
  if (!checkPassword(String(senha || ""))) {
    return Response.json({ ok: false, error: "Senha incorreta." }, { status: 401 });
  }
  const c = await cookies();
  c.set(SESSION_COOKIE, sessionToken(), { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 });
  return Response.json({ ok: true });
}
