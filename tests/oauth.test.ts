import { describe, it, expect, vi, beforeEach } from "vitest";

// Fluxo "Adicionar conta com Facebook" (OAuth) + vários perfis:
// - start: exige App ID salvo, monta o diálogo com o escopo EXATO e grava o
//   state em cookie httpOnly;
// - callback: state inválido não troca token; usuário que cancela recebe
//   mensagem amigável; sucesso importa as Páginas;
// - vários perfis: cada perfil é uma conta (pelo ID do perfil), reconectar
//   atualiza em vez de duplicar, Página é única pelo ID (token mais
//   recente) e remover uma conta não toca nas Páginas dos outros perfis.
// A Graph API é um fetch global falso e o banco é uma memória por tabela.

const h = vi.hoisted(() => {
  const creds = { appId: "123", appSecret: "segredo", loginConfigId: "" };
  const graph = {
    calls: [] as { url: string; method: string }[],
    codeResult: { access_token: "SHORT" } as any,
    exchangeResult: { access_token: "LONG" } as any,
    me: { id: "U1", name: "Perfil Um", picture: { data: { url: "https://img/u1.jpg" } } } as any,
    pages: [] as any[],
  };
  const tables = new Map<any, any[]>();
  let nextAccountId = 1;
  let nextPageId = 1;

  const snakeToCamel = (s: string) => s.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
  // Extrai (campo, valores) de uma condição eq/inArray do Drizzle a partir
  // dos queryChunks: a coluna traz o nome no banco (snake_case) e o Param
  // traz o(s) valor(es).
  function analyzeCond(cond: any): { field?: string; values: any[] } {
    const out: { field?: string; values: any[] } = { values: [] };
    const walk = (c: any) => {
      if (!c || typeof c !== "object") return;
      if (Array.isArray(c)) return c.forEach(walk);
      if (c.queryChunks) return c.queryChunks.forEach(walk);
      if (typeof c.name === "string" && c.table) {
        if (!out.field) out.field = snakeToCamel(c.name);
        return;
      }
      if ("value" in c) {
        const v = c.value;
        if (Array.isArray(v)) {
          if (v.length && typeof v[0] !== "string") out.values.push(...v);
        } else if (typeof v !== "undefined") out.values.push(v);
      }
    };
    walk(cond);
    return out;
  }
  const matches = (row: any, cond: any) => {
    const { field, values } = analyzeCond(cond);
    if (!field || !values.length) return true;
    return values.includes(row[field]);
  };
  const rowsOf = (t: any) => {
    if (!tables.has(t)) tables.set(t, []);
    return tables.get(t)!;
  };

  const fakeDb = {
    select: () => {
      let table: any = null;
      let cond: any = null;
      const rows = () => rowsOf(table).filter((r) => (cond ? matches(r, cond) : true));
      const chain: any = {
        from: (t: any) => { table = t; return chain; },
        where: (c: any) => { cond = c; return chain; },
        orderBy: () => chain,
        limit: (n: number) => Promise.resolve(rows().slice(0, n)),
        then: (res: any, rej: any) => Promise.resolve(rows()).then(res, rej),
      };
      return chain;
    },
    insert: (table: any) => ({
      values: (v: any) => {
        const builder: any = {
          returning: async () => {
            const row = { id: nextAccountId++, createdAt: new Date(), ...v };
            rowsOf(table).push(row);
            return [row];
          },
          onConflictDoUpdate: async ({ set }: any) => {
            const rows = rowsOf(table);
            const existing = rows.find((r) => r.fbPageId === v.fbPageId);
            if (existing) Object.assign(existing, set);
            else rows.push({ id: nextPageId++, createdAt: new Date(), ...v });
          },
          then: (res: any, rej: any) => Promise.resolve().then(res, rej),
        };
        return builder;
      },
    }),
    update: (table: any) => {
      let setVals: any = null;
      const chain: any = {
        set: (v: any) => { setVals = v; return chain; },
        where: (cond: any) => {
          for (const row of rowsOf(table)) if (matches(row, cond)) Object.assign(row, setVals);
          return Promise.resolve();
        },
      };
      return chain;
    },
    delete: (table: any) => ({
      where: (cond: any) => {
        tables.set(table, rowsOf(table).filter((r) => !matches(r, cond)));
        return Promise.resolve();
      },
    }),
  };
  return { creds, graph, tables, fakeDb, rowsOf };
});

vi.mock("@/lib/auth", () => ({ requireAuth: async () => null }));
vi.mock("@/lib/settings", () => ({
  getMetaCredentials: async () => ({ ...h.creds }),
  getMetaLoginConfigId: async () => h.creds.loginConfigId,
  getSetting: async () => "",
  setSetting: async () => {},
}));
vi.mock("@/lib/db", async () => {
  const schema = await import("@/lib/schema");
  return { getDb: () => h.fakeDb, schema };
});

import * as schema from "@/lib/schema";
import { GET as startGET } from "@/app/api/accounts/oauth/start/route";
import { GET as callbackGET } from "@/app/api/accounts/oauth/callback/route";
import { POST as removePOST } from "@/app/api/accounts/remove/route";
import { OAUTH_CALLBACK_URL, OAUTH_SCOPES } from "@/lib/oauth";

const BASE = "https://postador-automatico-nu.vercel.app";

function graphFetch() {
  return async (url: string, opts: any = {}) => {
    const u = new URL(url);
    h.graph.calls.push({ url, method: opts.method || "GET" });
    let data: any;
    if (u.pathname === "/v21.0/oauth/access_token") {
      if (u.searchParams.get("code")) data = h.graph.codeResult;
      else if (u.searchParams.get("grant_type") === "fb_exchange_token") data = h.graph.exchangeResult;
      else data = { error: { message: "grant inesperado", code: 1 } };
    } else if (u.pathname === "/v21.0/me") data = h.graph.me;
    else if (u.pathname === "/v21.0/me/accounts") data = { data: h.graph.pages };
    else data = { error: { message: "rota inesperada: " + u.pathname, code: 404 }, __status: 404 };
    const status = data.__status || 200;
    const { __status, ...rest } = data;
    return new Response(JSON.stringify(rest), { status, headers: { "Content-Type": "application/json" } });
  };
}

function callbackReq(qs: string, cookie?: string) {
  return new Request(`${BASE}/api/accounts/oauth/callback?${qs}`, {
    headers: cookie ? { cookie } : {},
  });
}
const stateCookie = (s: string) => `postador_oauth_state=${s}`;
const locParams = (res: Response) => new URL(res.headers.get("location")!).searchParams;

beforeEach(() => {
  h.creds.appId = "123";
  h.creds.appSecret = "segredo";
  h.creds.loginConfigId = "";
  h.graph.calls = [];
  h.graph.codeResult = { access_token: "SHORT" };
  h.graph.exchangeResult = { access_token: "LONG" };
  h.graph.me = { id: "U1", name: "Perfil Um", picture: { data: { url: "https://img/u1.jpg" } } };
  h.graph.pages = [];
  h.tables.clear();
  vi.stubGlobal("fetch", graphFetch());
});

describe("OAuth start", () => {
  it("sem App ID salvo: volta para Contas com o erro pedindo para salvar antes", async () => {
    h.creds.appId = "";
    const res = await startGET(new Request(`${BASE}/api/accounts/oauth/start`));
    expect(res.status).toBe(302);
    const loc = res.headers.get("location")!;
    expect(loc).toContain("/contas");
    expect(locParams(res).get("oauth_erro")).toMatch(/salve o App ID/i);
    expect(loc).not.toContain("facebook.com");
  });

  it("monta o diálogo do Facebook com escopo EXATO, redirect_uri exato e state em cookie httpOnly", async () => {
    const res = await startGET(new Request(`${BASE}/api/accounts/oauth/start`));
    expect(res.status).toBe(302);
    const loc = new URL(res.headers.get("location")!);
    expect(loc.origin + loc.pathname).toBe("https://www.facebook.com/v21.0/dialog/oauth");
    expect(loc.searchParams.get("client_id")).toBe("123");
    expect(loc.searchParams.get("scope")).toBe("pages_show_list,pages_read_engagement,pages_manage_posts,pages_manage_engagement");
    expect(loc.searchParams.get("scope")).toBe(OAUTH_SCOPES);
    expect(loc.searchParams.get("scope")).not.toContain("pages_read_user_content");
    expect(loc.searchParams.get("redirect_uri")).toBe(OAUTH_CALLBACK_URL);
    expect(loc.searchParams.get("redirect_uri")).toBe("https://postador-automatico-nu.vercel.app/api/accounts/oauth/callback");
    expect(loc.searchParams.get("response_type")).toBe("code");
    const state = loc.searchParams.get("state");
    expect(state).toBeTruthy();
    const cookie = res.headers.get("set-cookie")!;
    expect(cookie).toContain(`postador_oauth_state=${state}`);
    expect(cookie).toContain("HttpOnly");
    // Sem config_id salvo: nenhum parâmetro config_id na URL.
    expect(loc.searchParams.get("config_id")).toBeNull();
  });

  it("com config_id salvo (Login para Empresas): URL leva config_id e NENHUM scope", async () => {
    h.creds.loginConfigId = "987654321";
    const res = await startGET(new Request(`${BASE}/api/accounts/oauth/start`));
    expect(res.status).toBe(302);
    const loc = new URL(res.headers.get("location")!);
    expect(loc.origin + loc.pathname).toBe("https://www.facebook.com/v21.0/dialog/oauth");
    expect(loc.searchParams.get("client_id")).toBe("123");
    expect(loc.searchParams.get("config_id")).toBe("987654321");
    // O Login para Empresas rejeita scope junto do config_id: não pode vir.
    expect(loc.searchParams.get("scope")).toBeNull();
    expect(loc.toString()).not.toContain("pages_read_user_content");
    expect(loc.searchParams.get("redirect_uri")).toBe(OAUTH_CALLBACK_URL);
    expect(loc.searchParams.get("response_type")).toBe("code");
    const state = loc.searchParams.get("state");
    expect(state).toBeTruthy();
    const cookie = res.headers.get("set-cookie")!;
    expect(cookie).toContain(`postador_oauth_state=${state}`);
    expect(cookie).toContain("HttpOnly");
  });

  it("config_id só com espaços conta como vazio: volta ao fluxo com scope", async () => {
    h.creds.loginConfigId = "   ";
    const res = await startGET(new Request(`${BASE}/api/accounts/oauth/start`));
    const loc = new URL(res.headers.get("location")!);
    expect(loc.searchParams.get("config_id")).toBeNull();
    expect(loc.searchParams.get("scope")).toBe(OAUTH_SCOPES);
    expect(loc.searchParams.get("scope")).not.toContain("pages_read_user_content");
  });
});

describe("OAuth callback", () => {
  it("usuário cancelou no Facebook: mensagem amigável e nenhuma chamada de token", async () => {
    const res = await callbackGET(callbackReq("error=access_denied&error_reason=user_denied&error_description=The+user+denied+your+request"));
    expect(res.status).toBe(302);
    expect(locParams(res).get("oauth_erro")).toMatch(/cancelou a autorização/i);
    expect(h.graph.calls).toHaveLength(0);
  });

  it("state divergente do cookie: recusa sem trocar o código por token", async () => {
    const res = await callbackGET(callbackReq("code=CODE&state=abc", stateCookie("xyz")));
    expect(locParams(res).get("oauth_erro")).toMatch(/expirou/i);
    expect(h.graph.calls).toHaveLength(0);
  });

  it("sem cookie de state: recusa do mesmo jeito", async () => {
    const res = await callbackGET(callbackReq("code=CODE&state=abc"));
    expect(locParams(res).get("oauth_erro")).toMatch(/expirou/i);
    expect(h.graph.calls).toHaveLength(0);
  });

  it("sucesso: troca code → token, importa Páginas e cria a conta com foto do perfil", async () => {
    h.graph.pages = [
      { id: "P1", name: "Página Um", category: "Mídia", access_token: "PT1" },
      { id: "P2", name: "Página Dois", access_token: "PT2" },
    ];
    const res = await callbackGET(callbackReq("code=CODE&state=s1", stateCookie("s1")));
    expect(res.status).toBe(302);
    expect(locParams(res).get("oauth_ok")).toBe("2");
    // O cookie de state é limpo no retorno.
    expect(res.headers.get("set-cookie")).toContain("Max-Age=0");
    const accounts = h.rowsOf(schema.accounts);
    expect(accounts).toHaveLength(1);
    expect(accounts[0]).toMatchObject({ fbUserId: "U1", name: "Perfil Um", longToken: "LONG", fbPictureUrl: "https://img/u1.jpg" });
    const pages = h.rowsOf(schema.pages);
    expect(pages).toHaveLength(2);
    expect(pages.map((p: any) => p.pageToken).sort()).toEqual(["PT1", "PT2"]);
  });

  it("troca por longa duração recusada: importa com o token curto mesmo", async () => {
    h.graph.exchangeResult = { __status: 400, error: { message: "Error validating access token", code: 190 } };
    h.graph.pages = [{ id: "P1", name: "Página Um", access_token: "PT1" }];
    const res = await callbackGET(callbackReq("code=CODE&state=s1", stateCookie("s1")));
    expect(locParams(res).get("oauth_ok")).toBe("1");
    expect(h.rowsOf(schema.accounts)[0].longToken).toBe("SHORT");
  });

  it("erro cru da Meta na troca do code: vira mensagem genérica, sem vazar o texto técnico", async () => {
    h.graph.codeResult = { __status: 400, error: { message: "Invalid verification code format", code: 100 } };
    const res = await callbackGET(callbackReq("code=CODE&state=s1", stateCookie("s1")));
    const erro = locParams(res).get("oauth_erro")!;
    expect(erro).toMatch(/Não foi possível concluir a conexão/i);
    expect(erro).not.toContain("Invalid verification code");
    expect(h.rowsOf(schema.accounts)).toHaveLength(0);
  });

  it("login ok mas perfil sem Páginas: mensagem própria, nenhuma conta criada", async () => {
    h.graph.pages = [];
    const res = await callbackGET(callbackReq("code=CODE&state=s1", stateCookie("s1")));
    expect(locParams(res).get("oauth_erro")).toMatch(/nenhuma Página foi encontrada/i);
    expect(h.rowsOf(schema.accounts)).toHaveLength(0);
  });
});

describe("Vários perfis (padrão Diamante)", () => {
  async function loginComo(me: any, pages: any[]) {
    h.graph.me = me;
    h.graph.pages = pages;
    const res = await callbackGET(callbackReq("code=CODE&state=s1", stateCookie("s1")));
    expect(locParams(res).get("oauth_ok")).toBe(String(pages.length));
  }

  it("segundo perfil NÃO apaga as Páginas do primeiro; Página em comum fica única com o token mais recente", async () => {
    await loginComo(
      { id: "UA", name: "Perfil Principal" },
      [
        { id: "PSO", name: "Só do Principal", access_token: "T_SOLO_A" },
        { id: "PCOM", name: "Página em Comum", access_token: "T_COMUM_A" },
      ]
    );
    await loginComo(
      { id: "UB", name: "Perfil Secundário", picture: { data: { url: "https://img/ub.jpg" } } },
      [
        { id: "PCOM", name: "Página em Comum", access_token: "T_COMUM_B" },
        { id: "PSEC", name: "Só do Secundário", access_token: "T_SEC_B" },
      ]
    );
    const accounts = h.rowsOf(schema.accounts);
    expect(accounts).toHaveLength(2);
    const [a, b] = accounts;
    expect(a.fbUserId).toBe("UA");
    expect(b.fbUserId).toBe("UB");
    expect(b.fbPictureUrl).toBe("https://img/ub.jpg");

    const pages = h.rowsOf(schema.pages);
    expect(pages).toHaveLength(3); // nada duplicado
    const solo = pages.find((p: any) => p.fbPageId === "PSO");
    expect(solo.pageToken).toBe("T_SOLO_A"); // intocada pelo 2º perfil
    expect(solo.accountId).toBe(a.id);
    const comum = pages.find((p: any) => p.fbPageId === "PCOM");
    expect(comum.pageToken).toBe("T_COMUM_B"); // token mais recente
    expect(comum.accountId).toBe(b.id);
    const sec = pages.find((p: any) => p.fbPageId === "PSEC");
    expect(sec.pageToken).toBe("T_SEC_B");
    expect(sec.accountId).toBe(b.id);
  });

  it("reconectar o MESMO perfil atualiza a conta (sem duplicar) e renova os tokens", async () => {
    await loginComo({ id: "UA", name: "Perfil Principal" }, [{ id: "P1", name: "Página", access_token: "T1" }]);
    h.graph.exchangeResult = { access_token: "LONG2" };
    await loginComo({ id: "UA", name: "Perfil Principal" }, [{ id: "P1", name: "Página", access_token: "T2" }]);
    const accounts = h.rowsOf(schema.accounts);
    expect(accounts).toHaveLength(1);
    expect(accounts[0].longToken).toBe("LONG2");
    const pages = h.rowsOf(schema.pages);
    expect(pages).toHaveLength(1);
    expect(pages[0].pageToken).toBe("T2");
  });

  it("remover uma conta apaga só as Páginas dela (e os posts delas), sem tocar nas dos outros perfis", async () => {
    await loginComo({ id: "UA", name: "Principal" }, [{ id: "PA", name: "Página A", access_token: "TA" }]);
    await loginComo({ id: "UB", name: "Secundário" }, [{ id: "PB", name: "Página B", access_token: "TB" }]);
    const [a, b] = h.rowsOf(schema.accounts);
    const pageB = h.rowsOf(schema.pages).find((p: any) => p.fbPageId === "PB");
    const pageA = h.rowsOf(schema.pages).find((p: any) => p.fbPageId === "PA");
    h.rowsOf(schema.posts).push(
      { id: 1, pageId: pageB.id, message: "post da B" },
      { id: 2, pageId: pageA.id, message: "post da A" }
    );
    const res = await removePOST(new Request(`${BASE}/api/accounts/remove`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ accountId: b.id }),
    }));
    const body = await res.json();
    expect(body).toMatchObject({ ok: true, removedPages: 1 });
    expect(h.rowsOf(schema.accounts).map((x: any) => x.id)).toEqual([a.id]);
    expect(h.rowsOf(schema.pages).map((p: any) => p.fbPageId)).toEqual(["PA"]);
    expect(h.rowsOf(schema.pages)[0].pageToken).toBe("TA");
    expect(h.rowsOf(schema.posts).map((p: any) => p.message)).toEqual(["post da A"]);
  });
});
