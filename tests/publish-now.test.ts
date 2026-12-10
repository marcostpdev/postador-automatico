import { describe, it, expect, vi, beforeEach } from "vitest";
import { MetaClient } from "@/lib/meta";

// Banco falso no mesmo nível de simulação da suíte (ver cron.test.ts): as
// consultas do Drizzle são encadeáveis e devolvem as linhas que o teste
// preparou; updates/inserts só são registrados. Quem decide o resultado é a
// Graph API falsa (fetch injetado no MetaClient) e o relógio falso do
// orçamento de tempo.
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

import { publishPostsNow } from "@/lib/robot";

function makePost(over: any = {}) {
  return {
    id: 1, pageId: 10, message: "Bom dia!", link: null, mediaUrls: [],
    postType: "feed", scheduledAt: new Date(), status: "agendado",
    fbPostId: null, error: null, firstComment: null, firstCommentImage: null,
    firstCommentDone: false, firstCommentDelayMinutes: null, firstCommentAt: null,
    firstCommentId: null, firstCommentDeleteAfterMinutes: null,
    firstCommentDeleteAt: null, firstCommentDeletedAt: null,
    secondComment: null, secondCommentAt: null,
    secondCommentDone: false, repeatEveryDays: null, repeatUntil: null,
    deleteAfterRepeat: false, batchId: "lote-teste", deleteAt: null,
    deletedAt: null, parentId: null, publishedAt: null, createdAt: new Date(),
    ...over,
  };
}

const okFetch = (onCall?: () => void) => async (url: string, _opts: any = {}) => {
  onCall?.();
  const u = new URL(url);
  if (u.pathname.endsWith("/feed")) return new Response(JSON.stringify({ id: "PG_999" }));
  if (u.pathname.endsWith("/comments")) return new Response(JSON.stringify({ id: "CM_1" }));
  return new Response(JSON.stringify({ error: { message: "rota inesperada", code: 404 } }), { status: 404 });
};

const failFetch = async () =>
  new Response(JSON.stringify({ error: { message: "Erro qualquer da Meta", code: 100 } }), { status: 400 });

describe("publishPostsNow (Publicar Agora)", () => {
  beforeEach(() => {
    h.state.posts = [];
    h.state.updates = [];
    h.state.inserted = [];
    h.state.page = { id: 10, fbPageId: "PG", pageToken: "TOKEN", name: "Página Teste" };
  });

  it("sem ids: tudo zero, sem tocar na Meta", async () => {
    let calls = 0;
    const meta = new MetaClient(okFetch(() => calls++) as any, "https://graph.facebook.com/v21.0");
    const r = await publishPostsNow([], { meta });
    expect(r).toMatchObject({ published: 0, failed: 0, pending: 0 });
    expect(calls).toBe(0);
  });

  it("publica todos os posts pedidos, com 1º comentário", async () => {
    h.state.posts = [makePost({ id: 1, firstComment: "Link na bio!" }), makePost({ id: 2 })];
    const meta = new MetaClient(okFetch() as any, "https://graph.facebook.com/v21.0");
    const r = await publishPostsNow([1, 2], { meta });
    expect(r.published).toBe(2);
    expect(r.failed).toBe(0);
    expect(r.pending).toBe(0);
    expect(r.comments).toBe(1);
    expect(r.published + r.failed + r.pending).toBe(2);
    // Os dois posts foram marcados como publicados no banco.
    expect(h.state.updates.filter((u) => u.status === "publicado")).toHaveLength(2);
  });

  it("página sem token: conta como falha e grava o erro", async () => {
    h.state.page = { id: 10, fbPageId: "PG", pageToken: null, name: "Página Teste" };
    h.state.posts = [makePost({ id: 1 })];
    const meta = new MetaClient(okFetch() as any, "https://graph.facebook.com/v21.0");
    const r = await publishPostsNow([1], { meta });
    expect(r).toMatchObject({ published: 0, failed: 1, pending: 0 });
    expect(h.state.updates.some((u) => u.status === "falha" && /sem token/i.test(u.error || ""))).toBe(true);
  });

  it("Meta responde 200 sem ID: vira falha com a mensagem de não-confirmação", async () => {
    h.state.posts = [makePost({ id: 1 })];
    // Sucesso vazio: sem "id"/"post_id" na resposta do /feed.
    const emptyFetch = async () => new Response(JSON.stringify({ success: true }));
    const meta = new MetaClient(emptyFetch as any, "https://graph.facebook.com/v21.0");
    const r = await publishPostsNow([1], { meta });
    expect(r).toMatchObject({ published: 0, failed: 1, pending: 0 });
    expect(h.state.updates.some((u) => u.status === "falha" && u.error === "A Meta não confirmou a criação do post (resposta sem ID).")).toBe(true);
    expect(h.state.updates.some((u) => u.status === "publicado")).toBe(false);
  });

  it("erro da Meta: conta como falha (post vai para a aba Falhas)", async () => {
    h.state.posts = [makePost({ id: 1 })];
    const meta = new MetaClient(failFetch as any, "https://graph.facebook.com/v21.0");
    const r = await publishPostsNow([1], { meta });
    expect(r).toMatchObject({ published: 0, failed: 1, pending: 0 });
    expect(h.state.updates.some((u) => u.status === "falha")).toBe(true);
  });

  it("ordem de postagem: publica na ordem dos ids pedidos, mesmo se o banco devolver as linhas embaralhadas", async () => {
    // Mesmo horário para todos (empate no scheduledAt) e o banco devolvendo
    // fora de ordem — quem manda é a ordem dos ids (= ordem dos cliques no
    // seletor: nº 1 primeiro). Sem a reordenação, sairia 3, 1, 2.
    const sameTime = new Date();
    h.state.posts = [
      makePost({ id: 3, scheduledAt: sameTime }),
      makePost({ id: 1, scheduledAt: sameTime }),
      makePost({ id: 2, scheduledAt: sameTime }),
    ];
    const meta = new MetaClient(okFetch() as any, "https://graph.facebook.com/v21.0");
    const r = await publishPostsNow([1, 2, 3], { meta });
    expect(r.published).toBe(3);
    const publishedOrder = r.details
      .filter((d) => d.includes("publicado na página"))
      .map((d) => Number(d.match(/Post (\d+)/)?.[1]));
    expect(publishedOrder).toEqual([1, 2, 3]);
  });

  it("orçamento de tempo esgotado: o restante fica pendente para o robô", async () => {
    h.state.posts = [makePost({ id: 1 }), makePost({ id: 2 }), makePost({ id: 3 })];
    let clock = 0;
    // Cada publicação "demora" 30 s no relógio falso; orçamento de 45 s.
    const meta = new MetaClient(okFetch(() => { clock += 30_000; }) as any, "https://graph.facebook.com/v21.0");
    const r = await publishPostsNow([1, 2, 3], { meta, budgetMs: 45_000, nowMs: () => clock });
    expect(r.published).toBe(2);
    expect(r.failed).toBe(0);
    expect(r.pending).toBe(1);
    expect(r.published + r.failed + r.pending).toBe(3);
  });

  it("1º comentário sem atraso: guarda o ID do comentário e o horário de deletar", async () => {
    h.state.posts = [makePost({ id: 1, firstComment: "Link!", firstCommentDeleteAfterMinutes: 60 })];
    const now = new Date("2026-12-10T09:15:00.000Z");
    const meta = new MetaClient(okFetch() as any, "https://graph.facebook.com/v21.0");
    const r = await publishPostsNow([1], { meta, now });
    expect(r.comments).toBe(1);
    const upd = h.state.updates.find((u) => u.status === "publicado");
    expect(upd.firstCommentDone).toBe(true);
    expect(upd.firstCommentId).toBe("CM_1");
    expect(upd.firstCommentDeleteAt.toISOString()).toBe("2026-12-10T10:15:00.000Z");
  });

  it("1º comentário com atraso: não comenta junto, fica pendente com horário", async () => {
    h.state.posts = [makePost({ id: 1, firstComment: "Link!", firstCommentDelayMinutes: 30 })];
    const now = new Date("2026-12-10T09:15:00.000Z");
    let commentCalls = 0;
    const meta = new MetaClient(okFetch(() => { commentCalls++; }) as any, "https://graph.facebook.com/v21.0");
    const r = await publishPostsNow([1], { meta, now });
    expect(r.published).toBe(1);
    expect(r.comments).toBe(0);
    const upd = h.state.updates.find((u) => u.status === "publicado");
    expect(upd.firstCommentDone).toBe(false);
    expect(upd.firstCommentAt.toISOString()).toBe("2026-12-10T09:45:00.000Z");
    expect(upd.error).toBeNull();
  });
});
