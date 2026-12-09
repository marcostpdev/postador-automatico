import { describe, it, expect } from "vitest";
import { generateCode, isValidHttpUrl } from "@/lib/shorten";

describe("encurtador", () => {
  it("gera códigos do tamanho certo e sem caracteres ambíguos", () => {
    const seq = [0, 0.5, 0.999, 0.1, 0.2, 0.3];
    let i = 0;
    const code = generateCode(6, () => seq[i++ % seq.length]);
    expect(code).toHaveLength(6);
    expect(code).not.toMatch(/[0oO1lI]/);
  });
  it("valida URLs http/https", () => {
    expect(isValidHttpUrl("https://exemplo.com/x")).toBe(true);
    expect(isValidHttpUrl("http://exemplo.com")).toBe(true);
    expect(isValidHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isValidHttpUrl("não é url")).toBe(false);
  });
});
