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
    expect(body.publishNow).toEqual({ published: 2, failed: 0, pending: 0, scheduledLater: 0 });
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
    expect(body.publishNow).toEqual({ published: 0, failed: 0, pending: 1, scheduledLater: 0 });
  });

  it("intervalo entre páginas no agendamento: cada página guarda seu horário escalonado, na ordem de seleção", async () => {
    const when = new Date(Date.now() + 3600000);
    const res = await POST(req({
      pageIds: [7, 8, 9], message: "Oi!",
      scheduledAt: when.toISOString(), pageIntervalSeconds: 300,
    }));
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(h.state.inserted).toHaveLength(3);
    const times = h.state.inserted.map((v) => new Date(v.scheduledAt).getTime());
    expect(times[0]).toBe(when.getTime());
    expect(times[1] - times[0]).toBe(300_000);
    expect(times[2] - times[0]).toBe(600_000);
    // Cada post é uma linha por página, com o pageId certo.
    expect(h.state.inserted.map((v) => v.pageId)).toEqual([7, 8, 9]);
    expect(publishPostsNowMock).not.toHaveBeenCalled();
  });

  it("sem intervalo (na hora exata): todas as páginas no mesmo horário", async () => {
    const when = new Date(Date.now() + 3600000);
    await POST(req({ pageIds: [7, 8], message: "Oi!", scheduledAt: when.toISOString() }));
    const times = h.state.inserted.map((v) => new Date(v.scheduledAt).getTime());
    expect(times).toEqual([when.getTime(), when.getTime()]);
  });

  it("Publicar Agora com intervalo: a 1ª página sai na hora e as demais ficam agendadas pelo intervalo", async () => {
    publishPostsNowMock.mockResolvedValue({ published: 1, failed: 0, pending: 0, comments: 0, details: [] });
    const before = Date.now();
    const res = await POST(req({
      pageIds: [7, 8, 9], message: "Oi!", publishNow: true, pageIntervalSeconds: 180,
    }));
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.created).toHaveLength(3);
    // Só o post da 1ª página foi para a publicação imediata.
    expect(publishPostsNowMock).toHaveBeenCalledTimes(1);
    expect(publishPostsNowMock.mock.calls[0][0]).toEqual([body.created[0]]);
    expect(body.publishNow).toEqual({ published: 1, failed: 0, pending: 0, scheduledLater: 2 });
    // E os horários ficaram escalonados de 3 em 3 minutos a partir de agora
    // (pequena folga: cada página captura o "agora" na sua vez).
    const times = h.state.inserted.map((v) => new Date(v.scheduledAt).getTime());
    expect(times[0]).toBeGreaterThanOrEqual(before);
    expect(times[1] - times[0]).toBeGreaterThanOrEqual(180_000);
    expect(times[1] - times[0]).toBeLessThan(181_000);
    expect(times[2] - times[0]).toBeGreaterThanOrEqual(360_000);
    expect(times[2] - times[0]).toBeLessThan(361_000);
  });

  it("ordem dos cliques manda no escalonamento: pageIds fora de ordem numérica são respeitados como vieram", async () => {
    // O seletor manda os ids na ordem em que o usuário clicou (nº 1 = 9,
    // nº 2 = 7, nº 3 = 8). A rota NÃO pode ordenar por id/nome: o post da
    // página 9 sai no horário-base, o da 7 um intervalo depois, o da 8 dois.
    const when = new Date(Date.now() + 3600000);
    const res = await POST(req({
      pageIds: [9, 7, 8], message: "Oi!",
      scheduledAt: when.toISOString(), pageIntervalSeconds: 300,
    }));
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(h.state.inserted.map((v) => v.pageId)).toEqual([9, 7, 8]);
    const times = h.state.inserted.map((v) => new Date(v.scheduledAt).getTime());
    expect(times[0]).toBe(when.getTime());
    expect(times[1] - times[0]).toBe(300_000);
    expect(times[2] - times[0]).toBe(600_000);
  });
});
