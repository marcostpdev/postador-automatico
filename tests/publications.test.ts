import { describe, it, expect, vi, beforeEach } from "vitest";
import { MetaClient } from "@/lib/meta";
import { planReschedule } from "@/lib/publications";

// Banco falso no mesmo nível de simulação da suíte (ver publish-now.test.ts):
// as consultas do Drizzle são encadeáveis e devolvem as linhas preparadas.
const h = vi.hoisted(() => {
  const state = {
    schema: null as any,
    posts: [] as any[],
    page: null as any,
    updates: [] as any[],
    inserted: [] as any[],
  };
  function rowsFor(table: any) {
    if (table === state.schema?.posts) return state.posts;
    if (table === state.schema?.pages) return state.page ? [state.page] : [];
    return [];
  }
  function selectChain() {
    let table: any = null;
    const chain: any = {
      from: (t: any) => { table = t; return chain; },
      where: () => chain,
      orderBy: () => chain,
      limit: () => Promise.resolve(rowsFor(table)),
      then: (res: any, rej: any) => Promise.resolve(rowsFor(table)).then(res, rej),
    };
    return chain;
  }
  const fakeDb = {
    select: () => selectChain(),
    update: () => {
      const chain: any = {
        set: (v: any) => { state.updates.push(v); return chain; },
        where: () => Promise.resolve(),
      };
      return chain;
    },
    insert: () => ({ values: (v: any) => { state.inserted.push(v); return Promise.resolve(); } }),
  };
  return { state, fakeDb };
});

vi.mock("@/lib/db", async () => {
  const schema = await import("@/lib/schema");
  h.state.schema = schema;
  return { getDb: () => h.fakeDb, schema };
});

// Pausa LIGADA: a chave "publications_paused" vale "1" para todos os testes
// deste arquivo (os demais settings ficam vazios).
vi.mock("@/lib/settings", () => ({
  getSetting: async (key: string) => (key === "publications_paused" ? "1" : ""),
  setSetting: async () => {},
  getMetaCredentials: async () => ({ appId: "", appSecret: "" }),
  getMetaLoginConfigId: async () => "",
}));

import { publishPostsNow } from "@/lib/robot";

function makePost(over: any = {}) {
  return {
    id: 1, pageId: 10, message: "Bom dia!", link: null, mediaUrls: [],
    postType: "feed", scheduledAt: new Date(), status: "agendado",
    fbPostId: null, error: null, firstComment: null, firstCommentImage: null,
    firstCommentDone: false, secondComment: null, secondCommentAt: null,
    secondCommentDone: false, repeatEveryDays: null, repeatUntil: null,
    deleteAfterRepeat: false, batchId: "lote-teste", deleteAt: null,
    deletedAt: null, parentId: null, publishedAt: null, createdAt: new Date(),
    ...over,
  };
}

describe("planReschedule (reagendar vencidos)", () => {
  it("lista vazia: devolve []", () => {
    expect(planReschedule([], new Date("2026-12-10T12:00:00"))).toEqual([]);
  });

  it("desloca todos por (agora − menor horário), preservando intervalos e ordem", () => {
    const posts = [
      { id: 1, scheduledAt: new Date("2026-12-10T08:00:00") },
      { id: 2, scheduledAt: new Date("2026-12-10T08:30:00") },
      { id: 3, scheduledAt: new Date("2026-12-10T10:00:00") },
    ];
    const now = new Date("2026-12-10T12:00:00");
    const plan = planReschedule(posts, now);
    // Delta = 4h (12:00 − 08:00): o mais antigo cai exatamente em "agora".
    expect(plan.map((p) => p.post.id)).toEqual([1, 2, 3]);
    expect(plan.map((p) => p.at.toISOString())).toEqual([
      new Date("2026-12-10T12:00:00").toISOString(),
      new Date("2026-12-10T12:30:00").toISOString(),
      new Date("2026-12-10T14:00:00").toISOString(),
    ]);
    // Intervalos originais preservados: 30 min entre 1→2 e 90 min entre 2→3.
    expect(plan[1].at.getTime() - plan[0].at.getTime()).toBe(30 * 60_000);
    expect(plan[2].at.getTime() - plan[1].at.getTime()).toBe(90 * 60_000);
  });
});

describe("publishPostsNow com as publicações pausadas", () => {
  beforeEach(() => {
    h.state.posts = [];
    h.state.updates = [];
    h.state.inserted = [];
    h.state.page = { id: 10, fbPageId: "PG", pageToken: "TOKEN", name: "Página Teste" };
  });

  it("não publica nada: tudo pendente, paused=true e ZERO chamadas à Meta", async () => {
    h.state.posts = [makePost({ id: 1 }), makePost({ id: 2 })];
    let calls = 0;
    const countingFetch = async () => {
      calls++;
      return new Response(JSON.stringify({ id: "PG_999" }));
    };
    const meta = new MetaClient(countingFetch as any, "https://graph.facebook.com/v21.0");
    const r = await publishPostsNow([1, 2], { meta });
    expect(r.paused).toBe(true);
    expect(r.published).toBe(0);
    expect(r.failed).toBe(0);
    expect(r.pending).toBe(2);
    expect(calls).toBe(0);
    // Nem o banco é tocado: nenhum post marcado como publicado/falha.
    expect(h.state.updates).toHaveLength(0);
    expect(r.details.join(" ")).toMatch(/pausadas/i);
  });
});
