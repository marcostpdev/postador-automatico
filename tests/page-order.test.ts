import { describe, it, expect } from "vitest";
import { addPagesInOrder, selectionOrder, togglePageSelection } from "@/lib/page-order";

// Ordem de postagem numerada (igual ao SocialSuite): o array de seleção
// guarda a ordem dos cliques — posição 1 posta primeiro. Nada de ordem
// alfabética nem por id.
describe("ordem de seleção das páginas (ordem dos cliques)", () => {
  it("selecionar fora da ordem alfabética/numérica mantém a ordem dos cliques", () => {
    let sel: number[] = [];
    sel = togglePageSelection(sel, 42); // "Zebra Notícias"
    sel = togglePageSelection(sel, 7); // "Alerta Notícias"
    sel = togglePageSelection(sel, 23); // "Mundo Debate"
    expect(sel).toEqual([42, 7, 23]);
    expect(selectionOrder(sel, 42)).toBe(1);
    expect(selectionOrder(sel, 7)).toBe(2);
    expect(selectionOrder(sel, 23)).toBe(3);
  });

  it("desselecionar renumera as restantes sem buracos", () => {
    let sel = [42, 7, 23, 9];
    sel = togglePageSelection(sel, 7); // tira a nº 2
    expect(sel).toEqual([42, 23, 9]);
    expect(selectionOrder(sel, 42)).toBe(1);
    expect(selectionOrder(sel, 23)).toBe(2);
    expect(selectionOrder(sel, 9)).toBe(3);
    expect(selectionOrder(sel, 7)).toBe(0);
  });

  it("desselecionar e selecionar de novo: a página volta como o último número", () => {
    let sel = [42, 7, 23];
    sel = togglePageSelection(sel, 42); // tira a nº 1
    sel = togglePageSelection(sel, 42); // seleciona de novo → vai para o fim
    expect(sel).toEqual([7, 23, 42]);
    expect(selectionOrder(sel, 42)).toBe(3);
  });

  it("'Selecionar Filtradas' acrescenta na ordem da lista exibida, sem duplicar nem mover quem já estava", () => {
    const sel = [23]; // já selecionada antes, é a nº 1
    const out = addPagesInOrder(sel, [42, 7, 23, 9]); // ordem da lista filtrada
    expect(out).toEqual([23, 42, 7, 9]);
    expect(selectionOrder(out, 23)).toBe(1);
    expect(selectionOrder(out, 9)).toBe(4);
  });

  it("chip de conjunto entra na ordem do conjunto, depois das já selecionadas", () => {
    const sel = [5];
    const out = addPagesInOrder(sel, [11, 12, 13]);
    expect(out).toEqual([5, 11, 12, 13]);
  });

  it("addPagesInOrder com lista vazia não muda nada", () => {
    expect(addPagesInOrder([3, 1], [])).toEqual([3, 1]);
  });
});
