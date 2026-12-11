import { describe, expect, it } from "vitest";
import { tokenExpiryInfo, tokenExpiryText, TOKEN_WARNING_DAYS } from "../lib/token-expiry";

const NOW = new Date("2026-12-11T12:00:00Z");
const inDays = (d: number) => new Date(NOW.getTime() + d * 24 * 60 * 60 * 1000);

describe("tokenExpiryInfo", () => {
  it("calcula os dias restantes", () => {
    expect(tokenExpiryInfo(inDays(60), false, NOW)).toEqual({ status: "ok", daysLeft: 60 });
    expect(tokenExpiryInfo(inDays(30), false, NOW).daysLeft).toBe(30);
  });

  it("avisa no limiar de 7 dias ou menos", () => {
    expect(TOKEN_WARNING_DAYS).toBe(7);
    expect(tokenExpiryInfo(inDays(8), false, NOW).status).toBe("ok");
    expect(tokenExpiryInfo(inDays(7), false, NOW)).toEqual({ status: "aviso", daysLeft: 7 });
    expect(tokenExpiryInfo(inDays(1), false, NOW).status).toBe("aviso");
    expect(tokenExpiryInfo(new Date(NOW.getTime() + 2 * 60 * 60 * 1000), false, NOW).status).toBe("aviso");
  });

  it("marca expirado quando a data já passou", () => {
    expect(tokenExpiryInfo(inDays(-1), false, NOW).status).toBe("expirado");
    expect(tokenExpiryInfo(NOW, false, NOW).status).toBe("expirado");
  });

  it("não expira (neverExpires ou expires_at=0 da Meta) nunca avisa", () => {
    expect(tokenExpiryInfo(null, true, NOW)).toEqual({ status: "nao-expira", daysLeft: null });
    expect(tokenExpiryInfo(inDays(1), true, NOW).status).toBe("nao-expira");
    expect(tokenExpiryInfo(0, false, NOW).status).toBe("sem-data");
  });

  it("sem data não avisa", () => {
    expect(tokenExpiryInfo(null, false, NOW).status).toBe("sem-data");
    expect(tokenExpiryInfo(undefined, undefined, NOW).status).toBe("sem-data");
    expect(tokenExpiryInfo("data-invalida", false, NOW).status).toBe("sem-data");
  });

  it("aceita data em string ISO (como vem da API)", () => {
    expect(tokenExpiryInfo(inDays(5).toISOString(), false, NOW)).toEqual({ status: "aviso", daysLeft: 5 });
  });
});

describe("tokenExpiryText", () => {
  it("monta os textos do aviso", () => {
    expect(tokenExpiryText(tokenExpiryInfo(inDays(3), false, NOW))).toBe("expira em 3 dias");
    expect(tokenExpiryText(tokenExpiryInfo(inDays(1), false, NOW))).toBe("expira amanhã");
    expect(tokenExpiryText(tokenExpiryInfo(inDays(-2), false, NOW))).toBe("já expirou");
    expect(tokenExpiryText(tokenExpiryInfo(null, true, NOW))).toBe("não expira");
    expect(tokenExpiryText(tokenExpiryInfo(null, false, NOW))).toBeNull();
  });
});
