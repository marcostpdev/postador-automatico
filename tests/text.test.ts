import { describe, it, expect } from "vitest";
import { resolveSpintax, applyTemplateVars, renderPostText } from "@/lib/text";

describe("spintax", () => {
  it("escolhe a alternativa conforme o rng", () => {
    expect(resolveSpintax("[Olá|Oi|Ei]", () => 0)).toBe("Olá");
    expect(resolveSpintax("[Olá|Oi|Ei]", () => 0.5)).toBe("Oi");
    expect(resolveSpintax("[Olá|Oi|Ei]", () => 0.99)).toBe("Ei");
  });
  it("resolve múltiplos grupos no mesmo texto", () => {
    const rng = () => 0;
    expect(resolveSpintax("[Bom|Boa] [dia|tarde]!", rng)).toBe("Bom dia!");
  });
  it("texto sem grupo fica intacto", () => {
    expect(resolveSpintax("Texto comum, sem spintax.", () => 0.7)).toBe("Texto comum, sem spintax.");
  });
});

describe("variáveis de modelo", () => {
  it("substitui {nome} e {primeiro_nome}", () => {
    expect(applyTemplateVars("Bem-vindo à {nome}!", { nome: "TV Bolsonaro Brasil" }))
      .toBe("Bem-vindo à TV Bolsonaro Brasil!");
    expect(applyTemplateVars("Oi, {primeiro_nome}!", { primeiroNome: "TV" })).toBe("Oi, TV!");
  });
  it("é case-insensitive", () => {
    expect(applyTemplateVars("{NOME} / {Primeiro_Nome}", { nome: "Página X", primeiroNome: "Página" }))
      .toBe("Página X / Página");
  });
  it("renderPostText combina spintax e nome da página", () => {
    expect(renderPostText("[Olá|Oi], {primeiro_nome}!", "Brasil Notícias TV", () => 0))
      .toBe("Olá, Brasil!");
  });
});
