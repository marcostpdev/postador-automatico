import { cookies } from "next/headers";
import { authEnabled, checkPassword, SESSION_COOKIE, sessionToken } from "@/lib/auth";
import {
  checkLoginBlock,
  getClientIp,
  getLoginAttemptStore,
  LOGIN_BLOCKED_MESSAGE,
  recordLoginFailure,
  registerLoginSuccess,
} from "@/lib/login-guard";

export async function POST(req: Request) {
  const { senha } = await req.json().catch(() => ({}));

  // Blindagem contra adivinhação de senha (ver lib/login-guard.ts):
  // bloqueio temporário POR IP, só para novos logins. Sessões já ativas e o
  // robô (/api/cron) não passam por aqui. Se a proteção falhar (banco fora
  // do ar, tabela ainda não criada), o login segue o fluxo normal.
  const store = authEnabled() ? getLoginAttemptStore() : null;
  const ip = getClientIp(req);
  if (store) {
    const block = await checkLoginBlock(store, ip).catch(() => null);
    if (block?.blocked) {
      // Nem compara a senha: daquele IP, nem a senha certa entra agora.
      return Response.json(
        { ok: false, error: LOGIN_BLOCKED_MESSAGE, retryAfterSeconds: block.retryAfterSeconds },
        { status: 429 }
      );
    }
  }

  if (!checkPassword(String(senha || ""))) {
    if (store) await recordLoginFailure(store, ip).catch(() => {});
    return Response.json({ ok: false, error: "Senha incorreta." }, { status: 401 });
  }

  if (store) await registerLoginSuccess(store, ip).catch(() => {});
  const c = await cookies();
  c.set(SESSION_COOKIE, sessionToken(), { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 });
  return Response.json({ ok: true });
}
