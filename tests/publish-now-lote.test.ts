import { describe, it, expect, vi, beforeEach } from "vitest";

const publishPostsNowMock = vi.fn();
vi.mock("@/lib/robot", () => ({ publishPostsNow: (...a: any[]) => publishPostsNowMock(...a) }));
vi.mock("@/lib/auth", () => ({ requireAuth: async () => null }));

const h = vi.hoisted(() => {
  const state = { posts: [] as any[], updated: [] as any[], paused: false };
  const fakeDb = {
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => {
            // devolve o próximo post da fila de fixtures, um por id pedido
            const p = state.posts.shift();
            return p ? [p] : [];
          },
        }),
      }),
    }),
    update: () => ({
      set: (v: any) => {
        state.updated.push(v);
        return { where: async () => undefined };
      },
    }),
  };
  return { state, fakeDb };
});
vi.mock("@/lib/db", async () => {
  const schema = await import("@/lib/schema");
  return { getDb: () => h.fakeDb, schema };
});
vi.mock("@/lib/publications", async (importOriginal) => {
  const orig: any = await importOriginal();
  return { ...orig, getPublicationsPaused: async () => h.state.paused };
});

import { POST } from "@/app/api/posts/publish-now/route";
import { storedPanelTimeZone } from "@/components/TimezoneSelect";

function req(body: any) {
  return new Request("https://app.exemplo.com/api/posts/publish-now", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("publicar agora a partir do reagendamento", () => {
  beforeEach(() => {
    publishPostsNowMock.mockReset();
    publishPostsNowMock.mockResolvedValue({ published: 1, failed: 0, pending: 0, comments: 0, paused: false, details: [] });
    h.state.posts = []; h.state.updated = []; h.state.paused = false;
  });

  it("fuso lembrado não manda mais: reagendar é sempre Brasília", () => {
    expect(storedPanelTimeZone()).toBe("America/Sao_Paulo");
  });

  it("primeira página sai agora, demais mantêm o intervalo de 1 min", async () => {
    const base = new Date("2026-12-11T17:15:00.000Z"); // 14:15 em SP, lote com falha
    h.state.posts = [0, 1, 2].map((i) => ({
      id: i + 1, status: "falha", scheduledAt: new Date(base.getTime() + i * 60000),
    }));
    const before = Date.now();
    const res = await POST(req({ ids: [1, 2, 3] }));
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.published).toBe(1);
    expect(body.scheduledLater).toBe(2);
    expect(publishPostsNowMock).toHaveBeenCalledWith([1], expect.anything());
    const times = h.state.updated.map((u) => new Date(u.scheduledAt).getTime());
    expect(times[0]).toBeGreaterThanOrEqual(before);
    expect(times[1] - times[0]).toBe(60000);
    expect(times[2] - times[0]).toBe(120000);
    expect(h.state.updated.every((u) => u.status === "agendado" && u.error === null)).toBe(true);
  });

  it("com a pausa global ligada, nada sai e nada é mexido", async () => {
    h.state.paused = true;
    const res = await POST(req({ ids: [1] }));
    const body = await res.json();
    expect(body.paused).toBe(true);
    expect(publishPostsNowMock).not.toHaveBeenCalled();
    expect(h.state.updated).toHaveLength(0);
  });
});
