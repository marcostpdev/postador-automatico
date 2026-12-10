import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Autenticação mobile (Fase 1 do app Publix): token Bearer assinado,
// login com a senha do painel e a guarda reutilizável requireApiAuth.
// O login-guard (banco) é simulado: aqui só interessa a fiação da rota.

vi.mock("@/lib/login-guard", () => ({
  getLoginAttemptStore: () => null,
  getClientIp: () => "203.0.113.10",
  checkLoginBlock: async () => null,
  recordLoginFailure: async () => {},
  registerLoginSuccess: async () => {},
  LOGIN_BLOCKED_MESSAGE: "Muitas tentativas erradas. Tente de novo em alguns minutos.",
}));

import {
  createMobileToken,
  verifyMobileToken,
  bearerToken,
  mobileTokenSecret,
  MOBILE_TOKEN_TTL_SECONDS,
} from "@/lib/mobile-auth";
import { requireApiAuth, sessionToken, SESSION_COOKIE } from "@/lib/auth";
import { POST as loginPOST } from "@/app/api/mobile/login/route";

const SENHA = "senha-certa-do-painel";
const SEGREDO = "segredo-de-teste";

function loginReq(senha: string) {
  return new Request("https://painel.exemplo.com/api/mobile/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ senha }),
  });
}

describe("lib/mobile-auth — token assinado", () => {
  it("cria e valida um token dentro da validade (30 dias)", () => {
    const now = 1_700_000_000;
    const { token, expiresAt } = createMobileToken(now, SEGREDO);
    const check = verifyMobileToken(token, now + 60, SEGREDO);
    expect(check.valid).toBe(true);
    if (check.valid) {
      expect(check.payload.sub).toBe("painel");
      expect(check.payload.exp - check.payload.iat).toBe(MOBILE_TOKEN_TTL_SECONDS);
    }
    expect(expiresAt).toBe(new Date((now + MOBILE_TOKEN_TTL_SECONDS) * 1000).toISOString());
  });

  it("rejeita token expirado", () => {
    const now = 1_700_000_000;
    const { token } = createMobileToken(now, SEGREDO);
    const check = verifyMobileToken(token, now + MOBILE_TOKEN_TTL_SECONDS + 1, SEGREDO);
    expect(check).toEqual({ valid: false, reason: "expired" });
  });

  it("rejeita token adulterado e token com outro segredo", () => {
    const now = 1_700_000_000;
    const { token } = createMobileToken(now, SEGREDO);
    const [h, , s] = token.split(".");
    const forgedPayload = Buffer.from(JSON.stringify({ sub: "painel", iat: now, exp: now + 99999999 })).toString("base64url");
    expect(verifyMobileToken(`${h}.${forgedPayload}.${s}`, now, SEGREDO)).toEqual({ valid: false, reason: "signature" });
    expect(verifyMobileToken(token, now, "outro-segredo")).toEqual({ valid: false, reason: "signature" });
  });

  it("rejeita lixo como token", () => {
    expect(verifyMobileToken("", 0, SEGREDO).valid).toBe(false);
    expect(verifyMobileToken("abc", 0, SEGREDO).valid).toBe(false);
    expect(verifyMobileToken("a.b.c", 0, SEGREDO).valid).toBe(false);
  });

  it("extrai o Bearer do cabeçalho Authorization", () => {
    const req = new Request("https://x.exemplo/", { headers: { authorization: "Bearer abc.def.ghi" } });
    expect(bearerToken(req)).toBe("abc.def.ghi");
    expect(bearerToken(new Request("https://x.exemplo/"))).toBeNull();
  });

  it("sem MOBILE_TOKEN_SECRET, deriva o segredo do CRON_SECRET (fallback do deploy)", () => {
    vi.stubEnv("MOBILE_TOKEN_SECRET", "");
    vi.stubEnv("CRON_SECRET", "cron-de-teste");
    vi.stubEnv("PAINEL_SENHA", SENHA);
    const s1 = mobileTokenSecret();
    expect(s1).toBeTruthy();
    expect(s1).not.toBe("cron-de-teste");
    const { token } = createMobileToken();
    expect(verifyMobileToken(token).valid).toBe(true);
    vi.unstubAllEnvs();
  });
});

describe("POST /api/mobile/login", () => {
  beforeEach(() => {
    vi.stubEnv("PAINEL_SENHA", SENHA);
    vi.stubEnv("MOBILE_TOKEN_SECRET", SEGREDO);
  });
  afterEach(() => vi.unstubAllEnvs());

  it("senha errada: 401 sem token", async () => {
    const res = await loginPOST(loginReq("errada"));
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.token).toBeUndefined();
  });

  it("senha certa: 200 com token válido de 30 dias", async () => {
    const res = await loginPOST(loginReq(SENHA));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(typeof body.token).toBe("string");
    expect(verifyMobileToken(body.token).valid).toBe(true);
    const expMs = new Date(body.expiresAt).getTime();
    expect(expMs - Date.now()).toBeGreaterThan(29 * 24 * 3600 * 1000);
  });
});

describe("requireApiAuth — cookie OU Bearer", () => {
  beforeEach(() => {
    vi.stubEnv("PAINEL_SENHA", SENHA);
    vi.stubEnv("MOBILE_TOKEN_SECRET", SEGREDO);
  });
  afterEach(() => vi.unstubAllEnvs());

  function req(headers: Record<string, string> = {}) {
    return new Request("https://painel.exemplo.com/api/mobile/dashboard", { headers });
  }

  it("sem credencial nenhuma: 401", () => {
    const denied = requireApiAuth(req());
    expect(denied?.status).toBe(401);
  });

  it("com Bearer válido: libera", () => {
    const { token } = createMobileToken();
    expect(requireApiAuth(req({ authorization: `Bearer ${token}` }))).toBeNull();
  });

  it("com Bearer inválido ou expirado: 401", () => {
    expect(requireApiAuth(req({ authorization: "Bearer lixo" }))?.status).toBe(401);
    const now = Math.floor(Date.now() / 1000) - MOBILE_TOKEN_TTL_SECONDS - 100;
    const { token } = createMobileToken(now);
    expect(requireApiAuth(req({ authorization: `Bearer ${token}` }))?.status).toBe(401);
  });

  it("com o cookie de sessão do painel: libera (cookie continua funcionando)", () => {
    const r = req({ cookie: `${SESSION_COOKIE}=${sessionToken()}` });
    expect(requireApiAuth(r)).toBeNull();
  });
});
