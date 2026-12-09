import { getMetaCredentials } from "@/lib/settings";
import { MetaClient } from "@/lib/meta";
import { importAccountWithToken } from "@/lib/import-account";
import {
  OAUTH_CALLBACK_URL,
  OAUTH_MSG,
  OAUTH_STATE_COOKIE,
  clearStateCookie,
  friendlyCallbackError,
  friendlyDialogError,
  readCookie,
  statesMatch,
} from "@/lib/oauth";

// Retorno do login com o Facebook. Só aceita com o cookie de state válido
// (gravado no início do fluxo, na mesma sessão do navegador). Troca o code
// pelo token no servidor — App Secret nunca sai do servidor — e importa as
// Páginas daquele perfil pela mesma lógica da importação manual. Todos os
// desfechos voltam para Contas Conectadas com mensagem em pt-BR.
function backToContas(req: Request, params: Record<string, string>) {
  const url = new URL("/contas", req.url);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return new Response(null, {
    status: 302,
    headers: { Location: url.toString(), "Set-Cookie": clearStateCookie() },
  });
}

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;

  // 1) A Meta devolveu erro no diálogo (ex.: o usuário cancelou/negou as
  // permissões). Nada de mostrar o texto cru que vem na URL.
  if (q.get("error") || q.get("error_reason") || q.get("error_code")) {
    return backToContas(req, { oauth_erro: friendlyDialogError(q) });
  }

  // 2) Sem state válido, não é um retorno legítimo do nosso fluxo.
  const state = q.get("state");
  const cookieState = readCookie(req.headers.get("cookie"), OAUTH_STATE_COOKIE);
  if (!statesMatch(state, cookieState)) {
    return backToContas(req, { oauth_erro: OAUTH_MSG.stateInvalido });
  }

  const code = q.get("code");
  if (!code) return backToContas(req, { oauth_erro: OAUTH_MSG.generico });

  const { appId, appSecret } = await getMetaCredentials();
  if (!appId || !appSecret) {
    return backToContas(req, { oauth_erro: OAUTH_MSG.semCredenciais });
  }

  try {
    const meta = new MetaClient();
    const shortToken = await meta.exchangeCodeForToken(appId, appSecret, code, OAUTH_CALLBACK_URL);
    // A importação tenta a troca por longa duração e, se a Meta recusar,
    // segue com o token curto mesmo (mesma reserva da importação manual).
    const r = await importAccountWithToken({ userToken: shortToken, meta });
    return backToContas(req, { oauth_ok: String(r.imported) });
  } catch (e: any) {
    if (e instanceof Error && /Nenhuma Página encontrada/.test(e.message)) {
      return backToContas(req, { oauth_erro: OAUTH_MSG.semPaginas });
    }
    return backToContas(req, { oauth_erro: friendlyCallbackError(e) });
  }
}
