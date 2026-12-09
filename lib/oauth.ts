import crypto from "crypto";
import { GRAPH_VERSION, MetaError } from "./meta";

// Login do Facebook (OAuth server-side) — o botão "Adicionar conta com
// Facebook" de Contas Conectadas, igual ao fluxo do SocialSuite: o usuário
// clica, entra no Facebook, aceita as permissões e as Páginas voltam
// importadas. Nenhum segredo passa pelo cliente: a troca do código pelo
// token acontece só no servidor (rota de callback).

// Endereço público do painel. A URI de redirecionamento cadastrada no app
// da Meta precisa ser EXATAMENTE esta; por isso ela não é montada a partir
// da requisição (que pode vir por outro host/prévia).
export const PANEL_URL = process.env.PANEL_URL || "https://postador-automatico-nu.vercel.app";
export const OAUTH_CALLBACK_URL = `${PANEL_URL}/api/accounts/oauth/callback`;

// Escopo EXATO pedido no login. NUNCA adicionar pages_read_user_content:
// essa permissão não é usada pelo painel e faz a Meta recusar o diálogo.
export const OAUTH_SCOPES = [
  "pages_show_list",
  "pages_read_engagement",
  "pages_manage_posts",
  "pages_manage_engagement",
].join(",");

export const OAUTH_STATE_COOKIE = "postador_oauth_state";
const STATE_MAX_AGE_SECONDS = 600; // 10 min para completar o login

// Monta a URL do diálogo de login. Dois modos:
// - COM configId (Login do Facebook para Empresas): manda config_id e NÃO
//   manda scope — a Meta rejeita os dois juntos, e as permissões vêm da
//   configuração criada no painel do app. Sem nenhuma configuração criada,
//   o diálogo responde "Recurso indisponível".
// - SEM configId (Login do Facebook clássico): manda o scope exato.
export function buildFacebookLoginUrl(appId: string, state: string, configId?: string): string {
  const url = new URL(`https://www.facebook.com/${GRAPH_VERSION}/dialog/oauth`);
  url.searchParams.set("client_id", appId);
  url.searchParams.set("redirect_uri", OAUTH_CALLBACK_URL);
  url.searchParams.set("state", state);
  const cfg = (configId || "").trim();
  if (cfg) {
    url.searchParams.set("config_id", cfg);
  } else {
    url.searchParams.set("scope", OAUTH_SCOPES);
  }
  url.searchParams.set("response_type", "code");
  return url.toString();
}

// --- state (proteção CSRF do fluxo) ---

export function generateOAuthState(): string {
  return crypto.randomBytes(24).toString("hex");
}

export function serializeStateCookie(state: string, maxAge = STATE_MAX_AGE_SECONDS): string {
  const parts = [
    `${OAUTH_STATE_COOKIE}=${state}`,
    "Path=/api/accounts/oauth",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAge}`,
  ];
  if (process.env.NODE_ENV === "production") parts.push("Secure");
  return parts.join("; ");
}

export function clearStateCookie(): string {
  return serializeStateCookie("", 0);
}

export function readCookie(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx < 0) continue;
    if (part.slice(0, idx).trim() === name) return decodeURIComponent(part.slice(idx + 1).trim());
  }
  return null;
}

export function statesMatch(a: string | null, b: string | null): boolean {
  if (!a || !b) return false;
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

// --- mensagens amigáveis (pt-BR, sem detalhes técnicos crus da Meta) ---

export const OAUTH_MSG = {
  semCredenciais:
    "Antes de conectar com o Facebook, salve o App ID e a Chave secreta do seu app em Configurações.",
  cancelado:
    "Você cancelou a autorização no Facebook, então nenhuma conta foi conectada. Quando quiser, clique de novo em “Adicionar conta com Facebook” e aceite as permissões.",
  stateInvalido:
    "A conexão com o Facebook expirou ou foi interrompida. Clique de novo em “Adicionar conta com Facebook” para tentar outra vez.",
  semPaginas:
    "O login funcionou, mas nenhuma Página foi encontrada nesta conta. Confira se este perfil administra alguma Página do Facebook e tente de novo.",
  generico:
    "Não foi possível concluir a conexão com o Facebook. Tente de novo em alguns instantes.",
};

// A Meta devolve error/error_reason/error_code na URL quando o usuário
// cancela ou algo falha no diálogo. Traduzimos sem repassar o texto cru.
export function friendlyDialogError(params: URLSearchParams): string {
  const reason = params.get("error_reason") || "";
  const error = params.get("error") || "";
  if (reason === "user_denied" || error === "access_denied") return OAUTH_MSG.cancelado;
  return OAUTH_MSG.generico;
}

// Erros das nossas chamadas à Graph API: só mostramos a mensagem quando ela
// já é a versão traduzida/amigável (MetaError.translated); o resto vira a
// mensagem genérica, para nunca vazar o texto técnico cru da Meta.
export function friendlyCallbackError(e: unknown): string {
  if (e instanceof MetaError && e.translated) return e.message;
  return OAUTH_MSG.generico;
}
