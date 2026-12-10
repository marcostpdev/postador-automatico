import crypto from "crypto";

// Autenticação do app de celular (Publix Mobile).
//
// O app não usa o cookie de sessão do painel: ele faz login uma vez com a
// senha do painel (POST /api/mobile/login) e recebe um token assinado
// (formato JWT simples, HS256) que vale 30 dias e vai no cabeçalho
// "Authorization: Bearer <token>" das rotas /api/mobile/*.
//
// Segredo de assinatura: MOBILE_TOKEN_SECRET, se definido. Sem ele, o
// segredo é DERIVADO de uma env que já existe em produção (CRON_SECRET,
// com reserva para a própria PAINEL_SENHA) com um rótulo próprio — assim o
// deploy não trava esperando variável nova e o token mobile continua
// impossível de forjar sem conhecer um dos segredos do servidor.
// Definir MOBILE_TOKEN_SECRET na Vercel é opcional (recomendado a longo
// prazo: permite trocar o segredo mobile sem mexer nos demais).

export const MOBILE_TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 dias

export function mobileTokenSecret(): string {
  const dedicated = process.env.MOBILE_TOKEN_SECRET;
  if (dedicated) return dedicated;
  const base = process.env.CRON_SECRET || process.env.PAINEL_SENHA || "";
  return crypto.createHmac("sha256", "publix-mobile-secret-v1").update(base).digest("hex");
}

function b64url(input: Buffer | string): string {
  return Buffer.from(input).toString("base64url");
}

export interface MobileTokenPayload {
  sub: string;
  iat: number; // segundos
  exp: number; // segundos
}

export function createMobileToken(nowSeconds: number = Math.floor(Date.now() / 1000), secret: string = mobileTokenSecret()): { token: string; expiresAt: string } {
  const header = { alg: "HS256", typ: "JWT" };
  const payload: MobileTokenPayload = {
    sub: "painel",
    iat: nowSeconds,
    exp: nowSeconds + MOBILE_TOKEN_TTL_SECONDS,
  };
  const signingInput = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(payload))}`;
  const signature = crypto.createHmac("sha256", secret).update(signingInput).digest();
  return {
    token: `${signingInput}.${b64url(signature)}`,
    expiresAt: new Date(payload.exp * 1000).toISOString(),
  };
}

export type MobileTokenCheck =
  | { valid: true; payload: MobileTokenPayload }
  | { valid: false; reason: "malformed" | "signature" | "expired" };

export function verifyMobileToken(token: string, nowSeconds: number = Math.floor(Date.now() / 1000), secret: string = mobileTokenSecret()): MobileTokenCheck {
  const parts = String(token || "").split(".");
  if (parts.length !== 3) return { valid: false, reason: "malformed" };
  const [h, p, s] = parts;
  let payload: MobileTokenPayload;
  try {
    const header = JSON.parse(Buffer.from(h, "base64url").toString("utf8"));
    if (header?.alg !== "HS256") return { valid: false, reason: "malformed" };
    payload = JSON.parse(Buffer.from(p, "base64url").toString("utf8"));
    if (typeof payload?.exp !== "number" || typeof payload?.iat !== "number") {
      return { valid: false, reason: "malformed" };
    }
  } catch {
    return { valid: false, reason: "malformed" };
  }
  const expected = crypto.createHmac("sha256", secret).update(`${h}.${p}`).digest();
  const given = Buffer.from(s, "base64url");
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) {
    return { valid: false, reason: "signature" };
  }
  if (payload.exp <= nowSeconds) return { valid: false, reason: "expired" };
  return { valid: true, payload };
}

/** Extrai o token de um cabeçalho "Authorization: Bearer <token>". */
export function bearerToken(req: Request): string | null {
  const auth = req.headers.get("authorization") || "";
  const m = /^Bearer\s+(.+)$/i.exec(auth.trim());
  return m ? m[1].trim() : null;
}
