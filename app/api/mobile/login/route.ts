import { authEnabled, checkPassword } from "@/lib/auth";
import { createMobileToken } from "@/lib/mobile-auth";
import {
  checkLoginBlock,
  getClientIp,
  getLoginAttemptStore,
  LOGIN_BLOCKED_MESSAGE,
  recordLoginFailure,
  registerLoginSuccess,
} from "@/lib/login-guard";

// Login do app de celular: recebe a MESMA senha do painel e devolve um
// token mobile (Bearer) de 30 dias. Não cria cookie nem mexe na sessão do
// painel. Vale a mesma blindagem anti-adivinhação por IP do login web.
export async function POST(req: Request) {
  const { senha } = await req.json().catch(() => ({}));

  const store = authEnabled() ? getLoginAttemptStore() : null;
  const ip = getClientIp(req);
  if (store) {
    const block = await checkLoginBlock(store, ip).catch(() => null);
    if (block?.blocked) {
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
  const { token, expiresAt } = createMobileToken();
  return Response.json({ ok: true, token, expiresAt });
}
