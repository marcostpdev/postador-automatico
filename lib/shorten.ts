// Encurtador: geração de códigos curtos (puro, testável).
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

export function generateCode(length = 6, rng: () => number = Math.random): string {
  let out = "";
  for (let i = 0; i < length; i++) {
    out += ALPHABET[Math.floor(rng() * ALPHABET.length)];
  }
  return out;
}

export function isValidHttpUrl(u: string): boolean {
  try {
    const url = new URL(u);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export function classifyDevice(userAgent: string): "Celular" | "Tablet" | "Computador" | "Outro" {
  if (!userAgent || !userAgent.trim()) return "Outro";
  const ua = userAgent;
  if (/iPad|Tablet/i.test(ua)) return "Tablet";
  if (/Mobile|Android|iPhone/i.test(ua)) return "Celular";
  return "Computador";
}
export function referrerHost(referrer: string | null): string {
  if (!referrer || !referrer.trim()) return "Direto";
  try { return new URL(referrer).host || "Direto"; } catch { return "Direto"; }
}
