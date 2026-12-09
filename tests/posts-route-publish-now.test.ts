import { describe, it, expect, vi, beforeEach } from "vitest";

// Fiação da rota POST /api/posts com o "Publicar Agora": o robô imediato é
// simulado (publishPostsNow) e o banco é um falso que só captura os inserts
// — o comportamento interno da publicação está em publish-now.test.ts.
const publishPostsNowMock = vi.fn();
vi.mock("@/lib/robot", () => ({ publishPostsNow: (...args: any[]) => publishPostsNowMock(...args) }));
vi.mock("@/lib/auth", () => ({ requireAuth: async () => null }));

const h = vi.hoisted(() => {
  const state = { inserted: [] as any[], nextId: 100 };
  const fakeDb = {
    insert: () => ({
      values: (v: any) => {
        state.inserted.push(v);
        const id = state.nextId++;
        return { returning: async () => [{ id }] };
      },
    }),
    select: () => {
      const chain: any = {
        from: () => chain, where: () => chain, orderBy: () => chain,
        limit: () => Promise.resolve([]),
        then: (res: any, rej: any) => Promise.resolve([]).then(res, rej),
      };
      return chain;
    },
  };
  return { state, fakeDb };
});
vi.mock("@/lib/db", async () => {
  const schema = await import("@/lib/schema");
  return { getDb: () => h.fakeDb, schema };
});

import { POST } from "@/app/api/posts/route";

function req(body: any) {
  return new Request("https://app.exemplo.com/api/posts", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/posts — Publicar Agora de verdade", () => {
  beforeEach(() => {
    publishPostsNowMock.mockReset();
    publishPostsNowMock.mockResolvedValue({ published: 2, failed: 0, pending: 0, comments: 0, details: [] });
    h.state.inserted = [];
    h.state.nextId = 100;
  });

  it("publishNow: publica os posts criados na mesma requisição e devolve o resumo real", async () => {
    const res = await POST(req({ pageIds: [1, 2], message: "Oi!", publishNow: true }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.created).toHaveLength(2);
    expect(publishPostsNowMock).toHaveBeenCalledTimes(1);
    expect(publishPostsNowMock.mock.calls[0][0]).toEqual(body.created);
    expect(body.publishNow).toEqual({ published: 2, failed: 0, pending: 0 });
  });

  it("agendamento comum: NÃO publica na hora e a resposta não traz resumo", async () => {
    const res = await POST(req({ pageIds: [1], message: "Oi!", scheduledAt: new Date(Date.now() + 3600000).toISOString() }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(publishPostsNowMock).not.toHaveBeenCalled();
    expect(body.publishNow).toBeUndefined();
  });

  it("publishNow com republicação: só os posts-base publicam agora (cópias futuras ficam agendadas)", async () => {
    const res = await POST(req({
      pageIds: [1], message: "Oi!", publishNow: true,
      republish: { offsetsMinutes: [120], deleteOffsetsMinutes: [null] },
    }));
    const body = await res.json();
    expect(body.created).toHaveLength(2); // base + 1 cópia futura
    expect(publishPostsNowMock).toHaveBeenCalledTimes(1);
    expect(publishPostsNowMock.mock.calls[0][0]).toEqual([body.created[0]]);
  });

  it("se a publicação imediata explodir, a resposta marca tudo como pendente (robô pega depois)", async () => {
    publishPostsNowMock.mockRejectedValue(new Error("banco caiu"));
    const res = await POST(req({ pageIds: [1], message: "Oi!", publishNow: true }));
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.publishNow).toEqual({ published: 0, failed: 0, pending: 1 });
  });
});
