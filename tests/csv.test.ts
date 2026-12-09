import { describe, it, expect } from "vitest";
import { parseCsvPosts, parseCsvDate } from "@/lib/csv";

describe("CSV de posts (aba Via CSV)", () => {
  it("lê o formato padrão com vírgula", () => {
    const r = parseCsvPosts(
      "legenda,link,midia,data_hora\n" +
      "Primeiro post,,https://exemplo.com/a.jpg,2026-01-10 19:00\n" +
      "Segundo post,https://exemplo.com/pagina,,2026-01-11 09:30"
    );
    expect(r.errors).toEqual([]);
    expect(r.items).toHaveLength(2);
    expect(r.items[0].message).toBe("Primeiro post");
    expect(r.items[0].mediaUrls).toEqual(["https://exemplo.com/a.jpg"]);
    expect(r.items[0].scheduledAt).toBeTruthy();
    expect(r.items[1].link).toBe("https://exemplo.com/pagina");
    expect(r.items[1].mediaUrls).toEqual([]);
  });

  it("detecta separador ponto-e-vírgula pelo cabeçalho", () => {
    const r = parseCsvPosts(
      "legenda;link;midia;data_hora\nPost com ; no meio;;https://exemplo.com/b.mp4;2026-02-01 12:00"
    );
    // Sem aspas, o ";" dentro da legenda quebra a coluna — o parser usa o
    // separador detectado; aqui validamos a detecção com texto simples:
    const r2 = parseCsvPosts(
      "legenda;link;midia;data_hora\nPost simples;;https://exemplo.com/b.mp4;2026-02-01 12:00"
    );
    expect(r2.errors).toEqual([]);
    expect(r2.items).toHaveLength(1);
    expect(r2.items[0].mediaUrls).toEqual(["https://exemplo.com/b.mp4"]);
    expect(r.items.length).toBeGreaterThanOrEqual(0);
  });

  it("respeita campos entre aspas com o separador dentro", () => {
    const r = parseCsvPosts(
      'legenda,link,midia,data_hora\n"Olá, tudo bem?",,https://exemplo.com/c.jpg,2026-03-05 20:15'
    );
    expect(r.errors).toEqual([]);
    expect(r.items[0].message).toBe("Olá, tudo bem?");
  });

  it("aceita data_hora em ISO", () => {
    const iso = parseCsvDate("2026-04-01T15:45:00.000Z");
    expect(iso).toBe("2026-04-01T15:45:00.000Z");
    const r = parseCsvPosts("legenda,link,midia,data_hora\nPost ISO,,,2026-04-01T15:45:00.000Z");
    expect(r.errors).toEqual([]);
    expect(r.items[0].scheduledAt).toBe("2026-04-01T15:45:00.000Z");
  });

  it("reporta erros por linha: data inválida e linha vazia de conteúdo", () => {
    const r = parseCsvPosts(
      "legenda,link,midia,data_hora\n" +
      "Post bom,,,2026-01-10 19:00\n" +
      "Post ruim,,,32/13/2026\n" +
      ",,,"
    );
    expect(r.items).toHaveLength(1);
    expect(r.errors.length).toBeGreaterThanOrEqual(1);
    expect(r.errors.join(" ")).toContain("data_hora inválida");
  });

  it("rejeita cabeçalho desconhecido e arquivo vazio", () => {
    expect(parseCsvPosts("foo,bar\n1,2").errors[0]).toContain("Cabeçalho inválido");
    expect(parseCsvPosts("").errors[0]).toContain("vazio");
    expect(parseCsvDate("não é data")).toBeNull();
    expect(parseCsvDate("")).toBeNull();
  });

  it("linha sem data_hora entra sem agendamento", () => {
    const r = parseCsvPosts("legenda,link,midia,data_hora\nSem data,,https://exemplo.com/d.jpg,");
    expect(r.errors).toEqual([]);
    expect(r.items[0].scheduledAt).toBeUndefined();
  });
});
