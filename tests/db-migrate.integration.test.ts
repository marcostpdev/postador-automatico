import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
// @ts-ignore — núcleo em JavaScript compartilhado com o script de migração
import { runMigration, MigrationRefusal } from "@/lib/db-migrate.mjs";

// Teste de integração da cópia: dois Postgres REAIS e descartáveis
// (pacote opcional "embedded-postgres", o mesmo usado no teste do script
// scripts/migrate-db.mjs). Se o pacote não estiver instalado ou os
// binários não puderem rodar neste ambiente (ex.: processo como root, que
// o Postgres recusa), os testes são PULADOS — a cobertura sempre ativa da
// rota fica em migrate-db-route.test.ts e a do núcleo em
// db-migrate-core.test.ts. Para rodar de verdade:
//   npm i -D embedded-postgres && npm test
// (num usuário comum, não root).

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MIGRATIONS_DIR = path.join(ROOT, "drizzle");

let servers: any[] = [];
let sourceUrl = "";
let targetUrl = "";
let bootError = "";

async function tryBoot() {
  const { default: EmbeddedPostgres } = await import("embedded-postgres");
  const mk = async (port: number) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "publix-pg-"));
    const pg = new EmbeddedPostgres({
      databaseDir: path.join(dir, "data"),
      user: "postgres",
      password: "ensaio",
      port,
      persistent: false,
    });
    await pg.initialise();
    await pg.start();
    await pg.createDatabase("banco");
    servers.push(pg);
    return `postgresql://postgres:ensaio@127.0.0.1:${port}/banco`;
  };
  sourceUrl = await mk(55541);
  targetUrl = await mk(55542);
}

async function seedSource() {
  const mig = postgres(sourceUrl, { max: 1, prepare: false, onnotice: () => {} });
  try {
    await migrate(drizzle(mig), { migrationsFolder: MIGRATIONS_DIR });
  } finally {
    await mig.end({ timeout: 5 });
  }
  const sql = postgres(sourceUrl, { max: 1, prepare: false });
  try {
    await sql`INSERT INTO settings (key, value) VALUES ('meta_app_id', '123456')`;
    await sql`INSERT INTO accounts (id, name, fb_user_id, user_token, created_at)
              VALUES (7, 'Conta Ensaio', 'fb-7', 'token-ensaio', '2026-01-02 03:04:05.123456')`;
    await sql`INSERT INTO pages (id, fb_page_id, name, page_token, account_id)
              VALUES (9, '111222333', 'Página Ensaio', 'page-token', 7)`;
    await sql`INSERT INTO page_groups (id, name) VALUES (3, 'Conjunto 1')`;
    await sql`INSERT INTO page_group_pages (group_id, page_id) VALUES (3, 9)`;
    await sql`INSERT INTO posts (id, page_id, message, media_urls, scheduled_at, status)
              VALUES (11, 9, 'Olá, ensaio 🎉', '["https://exemplo.com/foto.jpg"]', '2026-02-03 04:05:06.654321', 'agendado')`;
    await sql`INSERT INTO short_links (id, code, url) VALUES (5, 'abc', 'https://exemplo.com/destino')`;
    await sql`INSERT INTO link_clicks (id, link_id) VALUES (13, 5)`;
    await sql`INSERT INTO login_attempts (id, ip) VALUES (17, '203.0.113.9')`;
  } finally {
    await sql.end({ timeout: 5 });
  }
}

beforeAll(async () => {
  try {
    await tryBoot();
    await seedSource();
  } catch (e: any) {
    bootError = e?.message || String(e);
  }
}, 240_000);

afterAll(async () => {
  for (const s of servers) {
    try {
      await s.stop();
    } catch {
      /* servidor de ensaio: ignorar */
    }
  }
});

describe("integração: cópia entre dois Postgres reais", () => {
  it("copia todas as tabelas preservando IDs, JSON, unicode e microssegundos", async (ctx) => {
    if (!sourceUrl || !targetUrl) return ctx.skip();
    const result: any = await runMigration({
      sourceUrl,
      targetUrl,
      migrationsDir: MIGRATIONS_DIR,
      dropTargetFirst: false,
    });
    const byName = Object.fromEntries(result.tables.map((t: any) => [t.name, t]));
    expect(byName.settings).toEqual({ name: "settings", source: 1, target: 1 });
    expect(byName.accounts.source).toBe(1);
    expect(byName.pages.source).toBe(1);
    expect(byName.page_group_pages.source).toBe(1);
    expect(byName.posts.source).toBe(1);
    expect(byName.link_clicks.source).toBe(1);
    expect(byName.login_attempts.source).toBe(1);
    expect(result.totalSource).toBe(result.totalTarget);

    const sql = postgres(targetUrl, { max: 1, prepare: false });
    try {
      const [post] = await sql`SELECT id, message, media_urls, scheduled_at::text AS sched FROM posts`;
      expect(post.id).toBe(11);
      expect(post.message).toBe("Olá, ensaio 🎉");
      expect(post.media_urls).toEqual(["https://exemplo.com/foto.jpg"]);
      expect(post.sched).toContain("2026-02-03 04:05:06.654321");
      // Sequence reajustada: um insert novo ganha ID maior que o copiado.
      const [acc] = await sql`INSERT INTO accounts (name) VALUES ('Nova') RETURNING id`;
      expect(acc.id).toBeGreaterThan(7);
    } finally {
      await sql.end({ timeout: 5 });
    }
  }, 120_000);

  it("rodar de novo no modo protegido RECUSA (destino já migrado)", async (ctx) => {
    if (!sourceUrl || !targetUrl) return ctx.skip();
    await expect(
      runMigration({ sourceUrl, targetUrl, migrationsDir: MIGRATIONS_DIR, dropTargetFirst: false })
    ).rejects.toBeInstanceOf(MigrationRefusal);
  }, 120_000);

  it("no modo do script (apaga e recopia), rodar de novo funciona", async (ctx) => {
    if (!sourceUrl || !targetUrl) return ctx.skip();
    const again: any = await runMigration({
      sourceUrl,
      targetUrl,
      migrationsDir: MIGRATIONS_DIR,
      dropTargetFirst: true,
    });
    expect(again.totalSource).toBe(again.totalTarget);
    expect(again.totalSource).toBeGreaterThan(0);
  }, 120_000);
});
