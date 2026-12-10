import { describe, it, expect } from "vitest";
import { computeDashboardStats, taxaSeloPara, formataTaxa } from "@/lib/dashboard";

const posts = (status: string, n: number) => Array.from({ length: n }, () => ({ status }));

describe("computeDashboardStats", () => {
  it("conta posts na fila (status agendado)", () => {
    const s = computeDashboardStats({
      posts: [...posts("agendado", 31), ...posts("publicado", 5), ...posts("falha", 2)],
      pages: [],
      rules: [],
    });
    expect(s.postsNaFila).toBe(31);
  });

  it("taxa de sucesso 100,0% com selo Ótimo quando nada falhou", () => {
    const s = computeDashboardStats({ posts: posts("publicado", 12), pages: [], rules: [] });
    expect(s.taxaTexto).toBe("100,0%");
    expect(s.taxaPct).toBe(100);
    expect(s.taxaSelo).toEqual({ label: "Ótimo", tone: "otimo" });
  });

  it("taxa parcial: 3 publicados e 1 falha = 75,0% com selo Atenção", () => {
    const s = computeDashboardStats({
      posts: [...posts("publicado", 3), ...posts("falha", 1)],
      pages: [],
      rules: [],
    });
    expect(s.taxaTexto).toBe("75,0%");
    expect(s.taxaSelo?.label).toBe("Atenção");
  });

  it("faixa do meio: 9 publicados e 1 falha = 90,0% com selo Bom", () => {
    const s = computeDashboardStats({
      posts: [...posts("publicado", 9), ...posts("falha", 1)],
      pages: [],
      rules: [],
    });
    expect(s.taxaTexto).toBe("90,0%");
    expect(s.taxaSelo?.label).toBe("Bom");
  });

  it("sem posts processados: taxa '—' e sem selo", () => {
    const s = computeDashboardStats({ posts: posts("agendado", 4), pages: [], rules: [] });
    expect(s.taxaTexto).toBe("—");
    expect(s.taxaPct).toBeNull();
    expect(s.taxaSelo).toBeNull();
  });

  it("páginas conectadas ignora páginas desativadas", () => {
    const s = computeDashboardStats({
      posts: [],
      pages: [{ active: true }, { active: true }, {}, { active: false }],
      rules: [],
    });
    expect(s.paginasConectadas).toBe(3);
  });

  it("falhas recentes: apoio 'Tudo operando bem' com 0 e 'Precisam de atenção' com falhas", () => {
    const zero = computeDashboardStats({ posts: posts("publicado", 2), pages: [], rules: [] });
    expect(zero.falhas).toBe(0);
    expect(zero.falhasApoio).toBe("Tudo operando bem");
    const com = computeDashboardStats({ posts: posts("falha", 3), pages: [], rules: [] });
    expect(com.falhas).toBe(3);
    expect(com.falhasApoio).toBe("Precisam de atenção");
  });

  it("soma DMs e respostas automáticas das regras da Central de Respostas", () => {
    const s = computeDashboardStats({
      posts: [],
      pages: [],
      rules: [
        { dmsSentCount: 1000, publicRepliesCount: 900 },
        { dmsSentCount: 576, publicRepliesCount: 574 },
        {},
      ],
    });
    expect(s.dmsAutomaticas).toBe(1576);
    expect(s.respostasAutomaticas).toBe(1474);
  });

  it("sem regras, DMs e respostas mostram 0", () => {
    const s = computeDashboardStats({ posts: [], pages: [], rules: [] });
    expect(s.dmsAutomaticas).toBe(0);
    expect(s.respostasAutomaticas).toBe(0);
  });

  it("contadores inválidos (null/negativos) contam como 0", () => {
    const s = computeDashboardStats({
      posts: [],
      pages: [],
      rules: [{ dmsSentCount: null, publicRepliesCount: -5 }],
    });
    expect(s.dmsAutomaticas).toBe(0);
    expect(s.respostasAutomaticas).toBe(0);
  });
});

describe("taxaSeloPara / formataTaxa", () => {
  it("fronteiras das faixas do selo", () => {
    expect(taxaSeloPara(95).label).toBe("Ótimo");
    expect(taxaSeloPara(94.9).label).toBe("Bom");
    expect(taxaSeloPara(80).label).toBe("Bom");
    expect(taxaSeloPara(79.9).label).toBe("Atenção");
  });
  it("formata com vírgula e uma casa decimal", () => {
    expect(formataTaxa(100)).toBe("100,0%");
    expect(formataTaxa(87.5)).toBe("87,5%");
    expect(formataTaxa(0)).toBe("0,0%");
  });
});
