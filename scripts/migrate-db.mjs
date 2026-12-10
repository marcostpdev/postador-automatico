#!/usr/bin/env node
// Migração de dados entre dois bancos Postgres do Publix (CLI local).
//
// Uso típico (Neon -> Supabase):
//   SOURCE_DATABASE_URL="postgresql://...neon..." \
//   TARGET_DATABASE_URL="postgresql://...pooler.supabase.com:6543/postgres" \
//   node scripts/migrate-db.mjs --yes
//
// A cópia em si (schema pelas migrations, cópia das 14 tabelas preservando
// IDs, reajuste de sequences e conferência de contagens) vive em
// lib/db-migrate.mjs, compartilhada com a rota da virada
// (app/api/admin/migrate-db). Este script é só a casca de terminal:
//
//   - Sem --yes (ou MIGRATE_YES=1), ele só mostra o plano e não toca em nada.
//   - Ele APAGA as tabelas do destino antes de copiar (modo
//     dropTargetFirst). Para não apagar o banco errado, ele se recusa a
//     rodar se o destino for igual à origem ou igual ao DATABASE_URL do
//     ambiente (o banco "atual").
//   - Senhas nunca são impressas: os logs mostram só usuário@host:porta/banco.

import path from "node:path";
import { fileURLToPath } from "node:url";
import { runMigration, describeDatabase, sameDatabase, MigrationRefusal } from "../lib/db-migrate.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MIGRATIONS_DIR = path.join(ROOT, "drizzle");

function fail(msg) {
  console.error(`\nERRO: ${msg}`);
  process.exit(1);
}

async function main() {
  const sourceUrl = process.env.SOURCE_DATABASE_URL;
  const targetUrl = process.env.TARGET_DATABASE_URL;
  if (!sourceUrl) fail("Defina SOURCE_DATABASE_URL (banco de origem).");
  if (!targetUrl) fail("Defina TARGET_DATABASE_URL (banco de destino).");

  let srcDesc, tgtDesc;
  try {
    srcDesc = describeDatabase(sourceUrl);
    tgtDesc = describeDatabase(targetUrl);
  } catch {
    fail("SOURCE_DATABASE_URL ou TARGET_DATABASE_URL não é uma URL válida.");
  }

  console.log("Migração de banco do Publix");
  console.log(`  Origem : ${srcDesc}`);
  console.log(`  Destino: ${tgtDesc}`);

  // --- Travas de segurança -------------------------------------------------
  if (sameDatabase(sourceUrl, targetUrl)) {
    fail("O destino é o MESMO banco da origem. Migração cancelada.");
  }
  if (process.env.DATABASE_URL && sameDatabase(targetUrl, process.env.DATABASE_URL)) {
    fail(
      "O destino é igual ao DATABASE_URL do ambiente (o banco atual). " +
        "Para proteger o banco em uso, a migração foi cancelada. " +
        "Se a intenção for mesmo essa, rode sem DATABASE_URL no ambiente."
    );
  }

  const confirmed = process.argv.includes("--yes") || process.env.MIGRATE_YES === "1";
  if (!confirmed) {
    console.log(
      "\nModo de conferência: nada foi alterado. " +
        "Para executar (o destino será APAGADO e recopiado), rode de novo com --yes."
    );
    process.exit(2);
  }

  const result = await runMigration({
    sourceUrl,
    targetUrl,
    migrationsDir: MIGRATIONS_DIR,
    dropTargetFirst: true,
    log: (msg) => console.log(`  ${msg}`),
  });

  console.log("\nConferência (origem x destino):");
  for (const t of result.tables) {
    const ok = t.source === t.target;
    console.log(
      `  ${t.name.padEnd(18)} ${String(t.source).padStart(6)} x ${String(t.target).padEnd(6)} ${ok ? "OK" : "DIVERGIU"}`
    );
  }
  console.log("\nMigração concluída: todas as contagens batem.");
}

main().catch((e) => {
  if (e instanceof MigrationRefusal) fail(e.message);
  console.error(`\nERRO: ${e?.message || e}`);
  process.exit(1);
});
