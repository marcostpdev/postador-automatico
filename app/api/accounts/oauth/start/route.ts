import { requireAuth } from "@/lib/auth";
import { getMetaCredentials, getMetaLoginConfigId } from "@/lib/settings";
import {
  OAUTH_MSG,
  buildFacebookLoginUrl,
  generateOAuthState,
  serializeStateCookie,
} from "@/lib/oauth";

// Início do login com o Facebook ("Adicionar conta com Facebook"):
// exige a sessão do painel, guarda um state aleatório em cookie httpOnly
// de vida curta e redireciona para o diálogo OAuth da Meta. O botão fica
// sempre disponível — dá para conectar quantos perfis quiser.
export async function GET(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;

  const { appId, appSecret } = await getMetaCredentials();
  if (!appId || !appSecret) {
    const back = new URL("/contas", req.url);
    back.searchParams.set("oauth_erro", OAUTH_MSG.semCredenciais);
    return Response.redirect(back.toString(), 302);
  }

  // App com "Login do Facebook para Empresas" exige config_id no lugar do
  // scope; sem config_id salvo, segue o fluxo clássico com scope.
  const configId = await getMetaLoginConfigId();

  const state = generateOAuthState();
  return new Response(null, {
    status: 302,
    headers: {
      Location: buildFacebookLoginUrl(appId, state, configId),
      "Set-Cookie": serializeStateCookie(state),
    },
  });
}
