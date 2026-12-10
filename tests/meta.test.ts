import { describe, it, expect } from "vitest";
import { MetaClient } from "@/lib/meta";

// Fetch simulado que imita a Graph API e registra as chamadas.
function mockFetch(handlers: Record<string, any>) {
  const calls: { url: string; method: string; body: string }[] = [];
  const fn = async (url: string, opts: any = {}) => {
    const u = new URL(url);
    const key = `${opts.method || "GET"} ${u.pathname}`;
    calls.push({ url, method: opts.method || "GET", body: opts.body ? opts.body.toString() : "" });
    const h = handlers[key] || handlers[u.pathname];
    const data = typeof h === "function" ? h(u, opts) : h;
    if (!data) return new Response(JSON.stringify({ error: { message: "not mocked: " + key, code: 404 } }), { status: 404 });
    const status = data.__status || 200;
    const { __status, ...rest } = data;
    return new Response(JSON.stringify(rest), { status, headers: { "Content-Type": "application/json" } });
  };
  return { fn: fn as any, calls };
}

const BASE = "https://graph.facebook.com/v21.0";

describe("MetaClient com API simulada", () => {
  it("valida App ID/Secret (app access token + dados do app)", async () => {
    const { fn, calls } = mockFetch({
      [`GET /v21.0/oauth/access_token`]: { access_token: "APP_TOKEN" },
      [`GET /v21.0/123`]: { id: "123", name: "Meu Postador" },
    });
    const meta = new MetaClient(fn, BASE);
    const app = await meta.validateApp("123", "segredo");
    expect(app.appName).toBe("Meu Postador");
    expect(calls.length).toBe(2);
  });

  it("rejeita App Secret errado com mensagem em português", async () => {
    const { fn } = mockFetch({
      [`GET /v21.0/oauth/access_token`]: { __status: 400, error: { message: "Error validating client secret.", code: 1 } },
    });
    const meta = new MetaClient(fn, BASE);
    await expect(meta.validateApp("123", "errado")).rejects.toThrow(/Chave secreta/);
  });

  it("importa páginas de me/accounts", async () => {
    const { fn } = mockFetch({
      [`GET /v21.0/me/accounts`]: {
        data: [
          { id: "P1", name: "Página Um", category: "Loja", access_token: "PT1" },
          { id: "P2", name: "Página Dois", access_token: "PT2" },
        ],
      },
    });
    const meta = new MetaClient(fn, BASE);
    const pages = await meta.importPages("USER_TOKEN");
    expect(pages).toHaveLength(2);
    expect(pages[0].access_token).toBe("PT1");
  });

  it("troca token curto por longa duração", async () => {
    const { fn } = mockFetch({
      [`GET /v21.0/oauth/access_token`]: (u: URL) =>
        u.searchParams.get("grant_type") === "fb_exchange_token"
          ? { access_token: "LONG_TOKEN" }
          : { error: { message: "grant errado", code: 1 } },
    });
    const meta = new MetaClient(fn, BASE);
    await expect(meta.exchangeLongLivedToken("123", "segredo", "CURTO")).resolves.toBe("LONG_TOKEN");
  });

  it("publica no feed e comenta (fluxo do robô: post + 1º comentário)", async () => {
    const { fn, calls } = mockFetch({
      [`POST /v21.0/P1/feed`]: { id: "P1_POST9" },
      [`POST /v21.0/P1_POST9/comments`]: { id: "COMMENT1" },
    });
    const meta = new MetaClient(fn, BASE);
    const postId = await meta.publishFeed("P1", "PT", { message: "Olá!" });
    expect(postId).toBe("P1_POST9");
    const commentId = await meta.comment(postId, "PT", { message: "Primeiro!" });
    expect(commentId).toBe("COMMENT1");
    expect(calls.map((c) => c.method)).toEqual(["POST", "POST"]);
  });

  it("foto única: usa o post_id (do POST), não o id da foto", async () => {
    const { fn } = mockFetch({
      [`POST /v21.0/P1/photos`]: { id: "FOTO1", post_id: "P1_POSTFOTO" },
    });
    const meta = new MetaClient(fn, BASE);
    const id = await meta.publishPhotoPost("P1", "PT", { message: "Foto", imageUrls: ["https://x/1.jpg"] });
    expect(id).toBe("P1_POSTFOTO");
  });

  it("publica post com 2 fotos (uploads não publicados + feed anexado)", async () => {
    let uploads = 0;
    const { fn } = mockFetch({
      [`POST /v21.0/P1/photos`]: () => ({ id: `FOTO${++uploads}` }),
      [`POST /v21.0/P1/feed`]: { id: "P1_POSTF" },
    });
    const meta = new MetaClient(fn, BASE);
    const id = await meta.publishPhotoPost("P1", "PT", { message: "Fotos", imageUrls: ["https://x/1.jpg", "https://x/2.jpg"] });
    expect(id).toBe("P1_POSTF");
    expect(uploads).toBe(2);
  });

  it("resposta 200 SEM id/post_id é erro: a Meta não confirmou a criação", async () => {
    // A Graph API às vezes devolve sucesso vazio; sem ID, o post não existe
    // e o robô precisa marcar "falha", nunca um falso "publicado".
    const semId = { success: true };
    const { fn: fFeed } = mockFetch({ [`POST /v21.0/P1/feed`]: semId });
    await expect(new MetaClient(fFeed, BASE).publishFeed("P1", "PT", { message: "Oi" }))
      .rejects.toThrow("A Meta não confirmou a criação do post (resposta sem ID).");

    const { fn: fFoto } = mockFetch({ [`POST /v21.0/P1/photos`]: semId });
    await expect(new MetaClient(fFoto, BASE).publishPhoto("P1", "PT", { imageUrl: "https://x/1.jpg" }))
      .rejects.toThrow(/não confirmou a criação do post/);

    const { fn: fVideo } = mockFetch({ [`POST /v21.0/P1/videos`]: semId });
    await expect(new MetaClient(fVideo, BASE).publishVideo("P1", "PT", { videoUrl: "https://x/v.mp4" }))
      .rejects.toThrow(/não confirmou a criação do post/);
  });

  it("lote de fotos: feed final sem id também é erro", async () => {
    let uploads = 0;
    const { fn } = mockFetch({
      [`POST /v21.0/P1/photos`]: () => ({ id: `FOTO${++uploads}` }),
      [`POST /v21.0/P1/feed`]: { success: true },
    });
    const meta = new MetaClient(fn, BASE);
    await expect(meta.publishPhotoPost("P1", "PT", { message: "Fotos", imageUrls: ["https://x/1.jpg", "https://x/2.jpg"] }))
      .rejects.toThrow(/não confirmou a criação do post/);
    expect(uploads).toBe(2);
  });

  it("token expirado vira mensagem amigável (código 190)", async () => {
    const { fn } = mockFetch({
      [`GET /v21.0/me/accounts`]: { __status: 401, error: { message: "Session expired", code: 190 } },
    });
    const meta = new MetaClient(fn, BASE);
    await expect(meta.importPages("VELHO")).rejects.toThrow(/Token inválido ou expirado/);
  });
});
