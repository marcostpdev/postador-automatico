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
