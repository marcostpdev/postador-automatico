import { describe, it, expect } from "vitest";
import {
  DEFAULT_PAGE_INTERVAL_SECONDS, DEFAULT_PAGE_NAMES, namesForSelection,
  parseAgendarPrefs, resolveInitialSelection, serializeAgendarPrefs,
} from "@/lib/agendar-prefs";

const PAGES = [
  { id: 1, name: "Brasil Notícias TV" },
  { id: 2, name: "Brasil em Debate" },
  { id: 3, name: "TV Bolsonaro Brasil" },
  { id: 4, name: "Segredos do Destino" },
  { id: 5, name: "Direita x Esquerda - Debate Político" },
  { id: 6, name: "Alerta Notícias" },
  { id: 7, name: "Apoio a Flávio Bolsonaro Presidente 2026" },
];

describe("padrões persistentes do Agendar Post", () => {
  it("sem preferência salva: as 5 páginas padrão, na ordem exata", () => {
    const ids = resolveInitialSelection(PAGES, {});
    expect(ids).toEqual([5, 6, 7, 3, 2]);
    expect(namesForSelection(PAGES, ids)).toEqual(DEFAULT_PAGE_NAMES);
    // Brasil Notícias TV e Segredos do Destino ficam de fora.
    expect(ids).not.toContain(1);
    expect(ids).not.toContain(4);
  });

  it("intervalo padrão é 1 minuto", () => {
    expect(DEFAULT_PAGE_INTERVAL_SECONDS).toBe(60);
  });

  it("refresh simulado: data/horário, intervalo e seleção voltam como salvos", () => {
    // Simula o ciclo salvar → atualizar a página → restaurar.
    const saved = serializeAgendarPrefs({
      when: "2026-12-10T09:15",
      pageIntervalSeconds: 180,
      selectedPageNames: ["TV Bolsonaro Brasil", "Brasil Notícias TV"],
    });
    const restored = parseAgendarPrefs(saved);
    expect(restored.when).toBe("2026-12-10T09:15");
    expect(restored.pageIntervalSeconds).toBe(180);
    expect(resolveInitialSelection(PAGES, restored)).toEqual([3, 1]);
  });

  it("seleção limpa de propósito continua vazia (não volta o padrão)", () => {
    const restored = parseAgendarPrefs(serializeAgendarPrefs({ selectedPageNames: [] }));
    expect(resolveInitialSelection(PAGES, restored)).toEqual([]);
  });

  it("página que sumiu da lista é ignorada; caixa/espaços não atrapalham", () => {
    const ids = resolveInitialSelection(PAGES, {
      selectedPageNames: ["  alerta notícias ", "Página Que Não Existe", "Brasil em Debate"],
    });
    expect(ids).toEqual([6, 2]);
  });

  it("lixo salvo não quebra a tela", () => {
    expect(parseAgendarPrefs(null)).toEqual({});
    expect(parseAgendarPrefs("não é json")).toEqual({});
    expect(parseAgendarPrefs('{"when":"amanhã","pageIntervalSeconds":-3}')).toEqual({});
  });
});
