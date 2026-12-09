import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// O robô é simulado: os testes cobrem só a autenticação e o resumo da rota
// /api/cron (o fluxo do robô em si está em robot-flow.test.ts, e o banco é o
// mesmo nível de simulação da suíte — nenhum banco real é tocado).
const runRobotMock = vi.fn();
vi.mock("@/lib/robot", () => ({ runRobot: (...args: any[]) => runRobotMock(...args) }));

import { GET, POST } from "@/app/api/cron/route";

const SECRET = "segredo-de-teste-do-cron";

function req(url: string, headers: Record<string, string> = {}) {
  return new Request(url, { headers });
}

describe("rota /api/cron (agendador externo)", () => {
  beforeEach(() => {
    vi.stubEnv("CRON_SECRET", SECRET);
    runRobotMock.mockReset();
    runRobotMock.mockResolvedValue({
      published: 2, failed: 1, comments: 2, secondComments: 0, repeats: 1,
      details: ["detalhe interno que não deve vazar no resumo"],
    });
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("sem segredo: 401 e o robô NÃO executa", async () => {
    const res = await GET(req("https://app.exemplo.com/api/cron"));
    expect(res.status).toBe(401);
    expect(runRobotMock).not.toHaveBeenCalled();
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(JSON.stringify(body)).not.toContain(SECRET);
  });

  it("segredo errado (header e query): 401 e o robô NÃO executa", async () => {
    const r1 = await GET(req("https://app.exemplo.com/api/cron", { authorization: "Bearer errado" }));
    expect(r1.status).toBe(401);
    const r2 = await GET(req("https://app.exemplo.com/api/cron?secret=errado"));
    expect(r2.status).toBe(401);
    expect(runRobotMock).not.toHaveBeenCalled();
  });

  it("segredo certo no cabeçalho Authorization: executa e devolve o resumo", async () => {
    const res = await GET(req("https://app.exemplo.com/api/cron", { authorization: `Bearer ${SECRET}` }));
    expect(res.status).toBe(200);
    expect(runRobotMock).toHaveBeenCalledTimes(1);
    const body = await res.json();
    expect(body).toMatchObject({ ok: true, published: 2, failed: 1, comments: 2, repeats: 1 });
    expect(body.details).toBeUndefined(); // resumo curto, sem detalhes internos
    expect(JSON.stringify(body)).not.toContain(SECRET);
  });

  it("segredo certo via ?secret= (agendador sem cabeçalhos): executa", async () => {
    const res = await GET(req(`https://app.exemplo.com/api/cron?secret=${SECRET}`));
    expect(res.status).toBe(200);
    expect(runRobotMock).toHaveBeenCalledTimes(1);
  });

  it("POST com segredo no cabeçalho: executa", async () => {
    const res = await POST(new Request("https://app.exemplo.com/api/cron", {
      method: "POST",
      headers: { authorization: `Bearer ${SECRET}` },
    }));
    expect(res.status).toBe(200);
    expect(runRobotMock).toHaveBeenCalledTimes(1);
  });

  it("sem CRON_SECRET no ambiente: recusa tudo (401), mesmo com cabeçalho", async () => {
    vi.stubEnv("CRON_SECRET", "");
    const res = await GET(req("https://app.exemplo.com/api/cron", { authorization: "Bearer qualquer" }));
    expect(res.status).toBe(401);
    expect(runRobotMock).not.toHaveBeenCalled();
  });
});
