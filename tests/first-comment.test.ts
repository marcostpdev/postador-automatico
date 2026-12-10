import { describe, it, expect } from "vitest";
import {
  firstCommentDeleteAt, firstCommentDueAt, firstCommentRetryDue,
  resolveFirstComment, sanitizeCommentDelayMinutes,
  sanitizeCommentDeleteAfterMinutes,
} from "@/lib/first-comment";

describe("modos do 1º comentário", () => {
  it("mesmo em todas: usa o texto base", () => {
    expect(resolveFirstComment({ mode: "mesmo", base: "Link na bio!", pageId: 1, pageIndex: 0 })).toBe("Link na bio!");
    expect(resolveFirstComment({ mode: "mesmo", base: "  ", pageId: 1, pageIndex: 0 })).toBeNull();
  });

  it("variar: distribui em rodízio na ordem de seleção", () => {
    const variants = ["A", "B"];
    const got = [0, 1, 2, 3, 4].map((pageIndex) =>
      resolveFirstComment({ mode: "variar", variants, pageId: pageIndex + 1, pageIndex })
    );
    expect(got).toEqual(["A", "B", "A", "B", "A"]);
  });

  it("variar ignora variações vazias e cai para a base sem variações", () => {
    expect(resolveFirstComment({ mode: "variar", variants: ["", " B "], pageId: 1, pageIndex: 0 })).toBe("B");
    expect(resolveFirstComment({ mode: "variar", variants: [], base: "Base", pageId: 1, pageIndex: 0 })).toBe("Base");
  });

  it("um por página: texto próprio de cada página, com base de reserva", () => {
    const byPage = { "10": "Para a dez", "20": "Para a vinte" };
    expect(resolveFirstComment({ mode: "por-pagina", byPage, base: "Base", pageId: 20, pageIndex: 1 })).toBe("Para a vinte");
    expect(resolveFirstComment({ mode: "por-pagina", byPage, base: "Base", pageId: 30, pageIndex: 2 })).toBe("Base");
    expect(resolveFirstComment({ mode: "por-pagina", byPage: {}, pageId: 30, pageIndex: 2 })).toBeNull();
  });
});

describe("atraso e exclusão do 1º comentário", () => {
  it("atraso saneado: 0 = junto, teto de 7 dias", () => {
    expect(sanitizeCommentDelayMinutes(0)).toBe(0);
    expect(sanitizeCommentDelayMinutes(-5)).toBe(0);
    expect(sanitizeCommentDelayMinutes("30")).toBe(30);
    expect(sanitizeCommentDelayMinutes(999999)).toBe(7 * 24 * 60);
  });

  it("horário de sair e de deletar", () => {
    const pub = new Date("2026-12-10T09:15:00.000Z");
    expect(firstCommentDueAt(pub, 30).toISOString()).toBe("2026-12-10T09:45:00.000Z");
    expect(firstCommentDueAt(pub, 0).toISOString()).toBe(pub.toISOString());
    expect(firstCommentDeleteAt(pub, 60)?.toISOString()).toBe("2026-12-10T10:15:00.000Z");
    expect(firstCommentDeleteAt(pub, null)).toBeNull();
    expect(sanitizeCommentDeleteAfterMinutes("")).toBeNull();
    expect(sanitizeCommentDeleteAfterMinutes(0)).toBeNull();
  });

  it("nova tentativa só depois do atraso e dentro de 24h dele", () => {
    const publishedAt = new Date("2026-12-10T09:00:00.000Z");
    const firstCommentAt = new Date("2026-12-10T09:30:00.000Z");
    // Antes do atraso vencer: não sai.
    expect(firstCommentRetryDue({ publishedAt, firstCommentAt }, new Date("2026-12-10T09:10:00.000Z"))).toBe(false);
    // No horário: sai.
    expect(firstCommentRetryDue({ publishedAt, firstCommentAt }, firstCommentAt)).toBe(true);
    // 24h depois do horário devido: janela fechou.
    expect(firstCommentRetryDue({ publishedAt, firstCommentAt }, new Date("2026-12-11T09:31:00.000Z"))).toBe(false);
    // Sem atraso gravado (posts antigos): vale a publicação.
    expect(firstCommentRetryDue({ publishedAt, firstCommentAt: null }, new Date("2026-12-10T10:00:00.000Z"))).toBe(true);
    expect(firstCommentRetryDue({ publishedAt: null, firstCommentAt: null }, new Date())).toBe(false);
  });
});
