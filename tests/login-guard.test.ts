import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Blindagem do login do painel (lib/login-guard.ts + rota /api/auth/login):
// - 5 falhas do mesmo IP em 15 min → IP bloqueado por 15 min, com mensagem
//   amigável e SEM comparar a senha (nem a certa entra);
// - sucesso zera o contador do IP; outro IP não é afetado;
// - o bloqueio NÃO toca sessões nem o robô (/api/cron segue com o segredo
//   dele, provado no fim deste arquivo).
// A lógica é testada com um store em memória; a rota, com um banco falso
// no mesmo espírito das outras suítes (nenhum banco real é tocado).

import {
  checkLoginBlock,
  getClientIp,
  recordLoginFailure,
  registerLoginSuccess,
  LOGIN_BLOCKED_MESSAGE,
  type LoginAttemptStore,
} from "@/lib/login-guard";

// ---------- Parte A: lógica pura com store em memória ----------

function memoryStore() {
  const rows: { ip: string; at: Date }[] = [];
  const store: LoginAttemptStore & { rows: typeof rows } = {
    rows,
    async recentFailures(ip, since) {
      return rows.filter((r) => r.ip === ip && r.at >= since).map((r) => r.at);
    },
    async addFailure(ip, at) {
      rows.push({ ip, at });
    },
    async clearFailures(ip) {
      for (let i = rows.length - 1; i >= 0; i--) if (rows[i].ip === ip) rows.splice(i, 1);
    },
    async purgeOlderThan(cutoff) {
      for (let i = rows.length - 1; i >= 0; i--) if (rows[i].at < cutoff) rows.splice(i, 1);
    },
  };
  return store;
}

const T0 = new Date("2026-12-09T12:00:00Z").getTime();
const min = (n: number) => new Date(T0 + n * 60_000);
const IP = "1.2.3.4";

async function fail(store: LoginAttemptStore, ip: string, at: Date) {
  await recordLoginFailure(store, ip, at);
}

describe("login-guard: getClientIp", () => {
  it("usa o primeiro IP do x-forwarded-for (o do visitante)", () => {
    const req = new Request("https://x/login", {
      headers: { "x-forwarded-for": "9.9.9.9, 10.0.0.1, 10.0.0.2" },
    });
    expect(getClientIp(req)).toBe("9.9.9.9");
  });
  it("cai para o x-real-ip e, sem nada, para o rótulo 'desconhecido'", () => {
    expect(getClientIp(new Request("https://x/login", { headers: { "x-real-ip": "8.8.8.8" } }))).toBe("8.8.8.8");
    expect(getClientIp(new Request("https://x/login"))).toBe("desconhecido");
  });
});

describe("login-guard: regra de bloqueio", () => {
  it("4 falhas não bloqueiam; a 5ª dentro da janela bloqueia", async () => {
    const s = memoryStore();
    for (let i = 0; i < 4; i++) await fail(s, IP, min(i));
    expect((await checkLoginBlock(s, IP, min(4))).blocked).toBe(false);
    await fail(s, IP, min(4));
    const b = await checkLoginBlock(s, IP, min(4));
    expect(b.blocked).toBe(true);
    // Bloqueio até 15 min depois da última falha (min 4) → faltam ~15 min.
    expect(b.retryAfterSeconds).toBeGreaterThan(14 * 60);
    expect(b.retryAfterSeconds).toBeLessThanOrEqual(15 * 60);
  });

  it("5 falhas ESPALHADAS além da janela de 15 min não bloqueiam", async () => {
    const s = memoryStore();
    for (const m of [0, 10, 20, 30, 40]) await fail(s, IP, min(m));
    expect((await checkLoginBlock(s, IP, min(40))).blocked).toBe(false);
  });

  it("o bloqueio expira 15 min depois da falha mais recente do grupo", async () => {
    const s = memoryStore();
    for (let i = 0; i < 5; i++) await fail(s, IP, min(i)); // última no min 4
    expect((await checkLoginBlock(s, IP, min(18))).blocked).toBe(true); // 14 min depois
    expect((await checkLoginBlock(s, IP, min(19))).blocked).toBe(false); // 15 min depois
    expect((await checkLoginBlock(s, IP, min(60))).blocked).toBe(false);
  });

  it("falhas de um IP não afetam outro IP", async () => {
    const s = memoryStore();
    for (let i = 0; i < 5; i++) await fail(s, IP, min(i));
    expect((await checkLoginBlock(s, IP, min(5))).blocked).toBe(true);
    expect((await checkLoginBlock(s, "5.6.7.8", min(5))).blocked).toBe(false);
  });

  it("login com sucesso zera o contador do IP", async () => {
    const s = memoryStore();
    for (let i = 0; i < 4; i++) await fail(s, IP, min(i));
    await registerLoginSuccess(s, IP);
    for (let i = 0; i < 4; i++) await fail(s, IP, min(5 + i));
    expect((await checkLoginBlock(s, IP, min(9))).blocked).toBe(false);
    await fail(s, IP, min(9)); // 5ª depois do sucesso → bloqueia de novo
    expect((await checkLoginBlock(s, IP, min(9))).blocked).toBe(true);
  });

  it("registrar falha apaga registros velhos (limpeza preguiçosa, sem cron)", async () => {
    const s = memoryStore();
    await s.addFailure(IP, new Date(T0 - 25 * 60 * 60 * 1000)); // 25h atrás
    expect(s.rows).toHaveLength(1);
    await fail(s, IP, min(0));
    expect(s.rows).toHaveLength(1); // o velho sumiu, ficou só o novo
    expect(s.rows[0].at.getTime()).toBe(T0);
  });
});

// ---------- Parte B: a rota /api/auth/login com banco falso ----------

const h = vi.hoisted(() => {
  const rows: { id: number; ip: string; createdAt: Date }[] = [];
  let nextId = 1;

  const snakeToCamel = (s: string) => s.replace(/_([a-z])/g, (_, c) => c.toUpperCase());

  // Interpreta uma condição do Drizzle (eq/gte/lt combinados com and) a
  // partir dos queryChunks: coluna → operador (StringChunk) → Param.
  function predicates(cond: any): ((row: any) => boolean)[] {
    const tokens: any[] = [];
    const walk = (c: any) => {
      if (!c || typeof c !== "object") return;
      if (Array.isArray(c)) return c.forEach(walk);
      if (c.queryChunks) return c.queryChunks.forEach(walk);
      if (typeof c.name === "string" && c.table) {
        tokens.push({ col: snakeToCamel(c.name) });
        return;
      }
      if (Array.isArray(c.value) && typeof c.value[0] === "string") {
        const op = c.value.join("").trim();
        if (["=", ">=", "<=", ">", "<"].includes(op)) tokens.push({ op });
        return;
      }
      if ("value" in c) tokens.push({ param: c.value });
    };
    walk(cond);
    const preds: ((row: any) => boolean)[] = [];
    for (let i = 0; i + 2 < tokens.length + 1; i++) {
      const col = tokens[i]?.col, op = tokens[i + 1]?.op, param = tokens[i + 2]?.param;
      if (!col || !op || typeof param === "undefined") continue;
      preds.push((row: any) => {
        const a = row[col] instanceof Date ? row[col].getTime() : row[col];
        const b = param instanceof Date ? param.getTime() : (col === "createdAt" ? new Date(param).getTime() : param);
        switch (op) {
          case "=": return a === b;
          case ">=": return a >= b;
          case "<=": return a <= b;
          case ">": return a > b;
          case "<": return a < b;
          default: return true;
        }
      });
      i += 2;
    }
    return preds;
  }
  const matches = (row: any, cond: any) => predicates(cond).every((p) => p(row));

  const fakeDb = {
    select: () => {
      let table: any = null;
      let cond: any = null;
      const chain: any = {
        from: (t: any) => { table = t; return chain; },
        where: (c: any) => { cond = c; return chain; },
        then: (res: any, rej: any) =>
          Promise.resolve(rows.filter((r) => (cond ? matches(r, cond) : true))).then(res, rej),
      };
      return chain;
    },
    insert: (_table: any) => ({
      values: (v: any) => {
        rows.push({ id: nextId++, ...v });
        return Promise.resolve();
      },
    }),
    delete: (_table: any) => ({
      where: (cond: any) => {
        for (let i = rows.length - 1; i >= 0; i--) if (matches(rows[i], cond)) rows.splice(i, 1);
        return Promise.resolve();
      },
    }),
  };
  return { rows, fakeDb, reset() { rows.length = 0; nextId = 1; } };
});

const jar = vi.hoisted(() => ({ store: new Map<string, string>(), setCalls: [] as any[] }));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const v = jar.store.get(name);
      return v ? { name, value: v } : undefined;
    },
    set: (name: string, value: string, opts: any) => {
      jar.setCalls.push({ name, value, opts });
      jar.store.set(name, value);
    },
    delete: (name: string) => { jar.store.delete(name); },
  }),
}));

vi.mock("@/lib/db", async () => {
  const schema = await import("@/lib/schema");
  return { getDb: () => h.fakeDb, schema };
});

const runRobotMock = vi.fn();
vi.mock("@/lib/robot", () => ({ runRobot: (...args: any[]) => runRobotMock(...args) }));

import { POST as loginPOST } from "@/app/api/auth/login/route";
import { GET as cronGET } from "@/app/api/cron/route";
import { SESSION_COOKIE } from "@/lib/auth";

const SENHA = "senha-certa-do-painel";
const CRON = "segredo-de-teste-do-cron";

function loginReq(senha: string, ip = IP) {
  return new Request("https://painel.exemplo.com/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify({ senha }),
  });
}

describe("rota /api/auth/login (blindagem por IP)", () => {
  beforeEach(() => {
    vi.stubEnv("PAINEL_SENHA", SENHA);
    vi.stubEnv("CRON_SECRET", CRON);
    h.reset();
    jar.store.clear();
    jar.setCalls = [];
    runRobotMock.mockReset();
    runRobotMock.mockResolvedValue({ published: 0, failed: 0, comments: 0, secondComments: 0, repeats: 0, details: [] });
  });
  afterEach(() => vi.unstubAllEnvs());

  it("senha errada: 401 'Senha incorreta.' e registra a falha", async () => {
    const res = await loginPOST(loginReq("errada"));
    expect(res.status).toBe(401);
    expect((await res.json()).error).toBe("Senha incorreta.");
    expect(h.rows).toHaveLength(1);
    expect(h.rows[0].ip).toBe(IP);
  });

  it("senha certa: 200, grava o cookie de sessão e zera as falhas do IP", async () => {
    await loginPOST(loginReq("errada"));
    await loginPOST(loginReq("errada"));
    expect(h.rows).toHaveLength(2);
    const res = await loginPOST(loginReq(SENHA));
    expect(res.status).toBe(200);
    expect((await res.json()).ok).toBe(true);
    expect(jar.setCalls.some((c) => c.name === SESSION_COOKIE)).toBe(true);
    expect(h.rows).toHaveLength(0); // sucesso zerou o contador
  });

  it("5 falhas: a 6ª tentativa recebe 429 com a mensagem amigável — mesmo com a senha CERTA — e não grava cookie nem nova falha", async () => {
    for (let i = 0; i < 5; i++) {
      expect((await loginPOST(loginReq("errada"))).status).toBe(401);
    }
    expect(h.rows).toHaveLength(5);
    const res = await loginPOST(loginReq(SENHA)); // senha certa, mas IP bloqueado
    expect(res.status).toBe(429);
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.error).toBe(LOGIN_BLOCKED_MESSAGE);
    expect(body.error).toBe("Muitas tentativas erradas. Tente de novo em alguns minutos.");
    expect(body.retryAfterSeconds).toBeGreaterThan(0);
    expect(jar.setCalls.some((c) => c.name === SESSION_COOKIE)).toBe(false);
    expect(h.rows).toHaveLength(5); // tentativa bloqueada não prorroga o bloqueio
  });

  it("o bloqueio é por IP: outro IP entra normalmente com a senha certa", async () => {
    for (let i = 0; i < 5; i++) await loginPOST(loginReq("errada", IP));
    expect((await loginPOST(loginReq(SENHA, IP))).status).toBe(429);
    const outro = await loginPOST(loginReq(SENHA, "5.6.7.8"));
    expect(outro.status).toBe(200);
  });

  it("sucesso no meio zera: 4 falhas + sucesso + 4 falhas não bloqueia", async () => {
    for (let i = 0; i < 4; i++) await loginPOST(loginReq("errada"));
    expect((await loginPOST(loginReq(SENHA))).status).toBe(200);
    for (let i = 0; i < 4; i++) await loginPOST(loginReq("errada"));
    expect((await loginPOST(loginReq(SENHA))).status).toBe(200); // ainda entra
  });

  it("robô intocado: com o IP bloqueado no login, /api/cron com o segredo roda normal", async () => {
    for (let i = 0; i < 5; i++) await loginPOST(loginReq("errada", IP));
    expect((await loginPOST(loginReq(SENHA, IP))).status).toBe(429); // login bloqueado
    const res = await cronGET(new Request("https://painel.exemplo.com/api/cron", {
      headers: { authorization: `Bearer ${CRON}`, "x-forwarded-for": IP },
    }));
    expect(res.status).toBe(200);
    expect(runRobotMock).toHaveBeenCalledTimes(1);
  });
});
