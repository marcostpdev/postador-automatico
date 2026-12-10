import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// O núcleo da migração é simulado: estes testes cobrem a ROTA
// (autenticação pelo CRON_SECRET, leitura das variáveis, travas e o
// formato/sanitização das respostas). A cópia de verdade, entre dois
// bancos reais, está em db-migrate.integration.test.ts.
const runMigrationMock = vi.fn();
vi.mock("@/lib/db-migrate.mjs", () => ({
  runMigration: (...args: any[]) => runMigrationMock(...args),
  MigrationRefusal: class MigrationRefusal extends Error {
    refusal = true;
  },
}));

// @ts-ignore — módulo JS simulado acima
import { MigrationRefusal } from "@/lib/db-migrate.mjs";
import { POST } from "@/app/api/admin/migrate-db/route";

const SECRET = "segredo-de-teste-do-cron";
const SOURCE_URL =
  "postgresql://usuario:senha-super-secreta-origem@ep-origem.exemplo.neon.tech:5432/banco?sslmode=require";
const TARGET_URL =
  "postgresql://postgres.ref:senha-super-secreta-destino@aws-0-us-east-2.pooler.supabase.com:6543/postgres";

function req(headers: Record<string, string> = {}) {
  return new Request("https://app.exemplo.com/api/admin/migrate-db", {
    method: "POST",
    headers,
  });
}

function expectNoSecrets(body: any) {
  const text = JSON.stringify(body);
  expect(text).not.toContain("senha-super-secreta-origem");
  expect(text).not.toContain("senha-super-secreta-destino");
  expect(text).not.toContain(SOURCE_URL);
  expect(text).not.toContain(TARGET_URL);
  expect(text).not.toContain(SECRET);
}

describe("rota POST /api/admin/migrate-db (virada de banco)", () => {
  beforeEach(() => {
    vi.stubEnv("CRON_SECRET", SECRET);
    vi.stubEnv("OLD_DATABASE_URL", SOURCE_URL);
    vi.stubEnv("DATABASE_URL", TARGET_URL);
    runMigrationMock.mockReset();
    runMigrationMock.mockResolvedValue({
      tables: [
        { name: "settings", source: 3, target: 3 },
        { name: "accounts", source: 1, target: 1 },
        { name: "pages", source: 7, target: 7 },
      ],
      totalSource: 11,
      totalTarget: 11,
    });
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("sem o segredo do robô: 401 e nada é executado", async () => {
    const res = await POST(req());
    expect(res.status).toBe(401);
    expect(runMigrationMock).not.toHaveBeenCalled();
    expectNoSecrets(await res.json());
  });

  it("segredo errado: 401 e nada é executado", async () => {
    const res = await POST(req({ authorization: "Bearer errado" }));
    expect(res.status).toBe(401);
    expect(runMigrationMock).not.toHaveBeenCalled();
  });

  it("sem CRON_SECRET no ambiente: recusa tudo (401)", async () => {
    vi.stubEnv("CRON_SECRET", "");
    const res = await POST(req({ authorization: `Bearer ${SECRET}` }));
    expect(res.status).toBe(401);
    expect(runMigrationMock).not.toHaveBeenCalled();
  });

  it("sem OLD_DATABASE_URL: 400 explicando, sem executar", async () => {
    vi.stubEnv("OLD_DATABASE_URL", "");
    const res = await POST(req({ authorization: `Bearer ${SECRET}` }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.error).toContain("OLD_DATABASE_URL");
    expect(runMigrationMock).not.toHaveBeenCalled();
    expectNoSecrets(body);
  });

  it("sem DATABASE_URL: 400 explicando, sem executar", async () => {
    vi.stubEnv("DATABASE_URL", "");
    const res = await POST(req({ authorization: `Bearer ${SECRET}` }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.error).toContain("DATABASE_URL");
    expect(runMigrationMock).not.toHaveBeenCalled();
    expectNoSecrets(body);
  });

  it("sucesso: 200 com as contagens por tabela, sem URLs nem senhas", async () => {
    const res = await POST(req({ authorization: `Bearer ${SECRET}` }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.tables.pages).toEqual({ source: 7, target: 7 });
    expect(body.totalSource).toBe(11);
    expect(body.totalTarget).toBe(11);
    expectNoSecrets(body);

    // A rota chama o núcleo no modo protegido (nunca apaga o destino),
    // com a origem de OLD_DATABASE_URL e o destino de DATABASE_URL.
    expect(runMigrationMock).toHaveBeenCalledTimes(1);
    const arg = runMigrationMock.mock.calls[0][0];
    expect(arg.sourceUrl).toBe(SOURCE_URL);
    expect(arg.targetUrl).toBe(TARGET_URL);
    expect(arg.dropTargetFirst).toBe(false);
    expect(String(arg.migrationsDir).replace(/\\/g, "/")).toMatch(/\/drizzle$/);
  });

  it("destino já migrado (recusa do núcleo): 409 com a explicação", async () => {
    runMigrationMock.mockRejectedValue(
      new MigrationRefusal(
        "O destino já tem contas/páginas — ele já foi migrado (ou já está em uso). Nada foi copiado, para não duplicar."
      )
    );
    const res = await POST(req({ authorization: `Bearer ${SECRET}` }));
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.error).toContain("já foi migrado");
    expectNoSecrets(body);
  });

  it("origem igual ao destino (recusa do núcleo): 409", async () => {
    runMigrationMock.mockRejectedValue(
      new MigrationRefusal("O destino é o MESMO banco da origem. Migração cancelada.")
    );
    const res = await POST(req({ authorization: `Bearer ${SECRET}` }));
    expect(res.status).toBe(409);
    expect((await res.json()).ok).toBe(false);
  });

  it("erro inesperado citando a URL/senha: 500 com a mensagem sanitizada", async () => {
    runMigrationMock.mockRejectedValue(
      new Error(`falha ao conectar em ${TARGET_URL} (senha senha-super-secreta-destino recusada)`)
    );
    const res = await POST(req({ authorization: `Bearer ${SECRET}` }));
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.error).toContain("falha ao conectar");
    expectNoSecrets(body);
  });
});
