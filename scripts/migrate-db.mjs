#!/usr/bin/env node
// Migração de dados entre dois bancos Postgres do Publix.
//
// Uso típico (Neon -> Supabase):
//   SOURCE_DATABASE_URL="postgresql://...neon..." \
//   TARGET_DATABASE_URL="postgresql://...pooler.supabase.com:6543/postgres" \
//   node scripts/migrate-db.mjs --yes
//
// O que ele faz:
//   1. Recria o schema no DESTINO aplicando as migrations Drizzle (pasta drizzle/).
//   2. Copia TODAS as tabelas da ORIGEM, na ordem das dependências,
//      preservando IDs e a ordem dos registros.
//   3. Reajusta as sequences (serial) para o maior ID copiado.
//   4. Confere a contagem de linhas de cada tabela (origem x destino) e
//      termina com erro se qualquer uma divergir.
//
// Segurança:
//   - Sem --yes (ou MIGRATE_YES=1), ele só mostra o plano e não toca em nada.
//   - Ele APAGA as tabelas do destino antes de copiar. Para não apagar o
//     banco errado, ele se recusa a rodar se o destino for igual à origem
//     ou igual ao DATABASE_URL do ambiente (o banco "atual").
//   - Senhas nunca são impressas: os logs mostram só usuário@host:porta/banco.

import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MIGRATIONS_DIR = path.join(ROOT, "drizzle");

// Ordem de cópia: pais antes dos filhos (as referências são por inteiros,
// sem FK formal, mas a ordem mantém o destino íntegro a qualquer momento).
// `serial: true` = tem coluna id serial cuja sequence precisa de reajuste.
const TABLES = [
  { name: "settings", serial: false },
  { name: "accounts", serial: true },
  { name: "pages", serial: true },
  { name: "page_groups", serial: true },
  { name: "page_group_pages", serial: false },
  { name: "templates", serial: true },
  { name: "schedule_grids", serial: true },
  { name: "posts", serial: true },
  { name: "auto_rules", serial: true },
  { name: "short_links", serial: true },
  { name: "link_clicks", serial: true },
  { name: "bio_links", serial: true },
  { name: "inbox_items", serial: true },
  { name: "login_attempts", serial: true },
];

function fail(msg) {
  console.error(`\nERRO: ${msg}`);
  process.exit(1);
}

// Representação segura da URL (sem senha) para logs e comparações.
function describe(raw) {
  const u = new URL(raw);
  return `${u.protocol}//${decodeURIComponent(u.username)}@${u.hostname}:${u.port || "5432"}${u.pathname}`;
}

function sameDatabase(a, b) {
  try {
    const x = new URL(a);
    const y = new URL(b);
    return (
      x.hostname.toLowerCase() === y.hostname.toLowerCase() &&
      (x.port || "5432") === (y.port || "5432") &&
      x.pathname === y.pathname &&
      decodeURIComponent(x.username) === decodeURIComponent(y.username)
    );
  } catch {
    return a === b;
  }
}

async function tableColumns(sql, table) {
  const rows = await sql`
    SELECT column_name, data_type FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = ${table}
    ORDER BY ordinal_position`;
  return rows; // [{ column_name, data_type }] na ordem da tabela
}

async function countRows(sql, table) {
  const [r] = await sql`SELECT count(*)::int AS n FROM ${sql(table)}`;
  return r.n;
}

async function main() {
  const sourceUrl = process.env.SOURCE_DATABASE_URL;
  const targetUrl = process.env.TARGET_DATABASE_URL;
  if (!sourceUrl) fail("Defina SOURCE_DATABASE_URL (banco de origem).");
  if (!targetUrl) fail("Defina TARGET_DATABASE_URL (banco de destino).");

  let srcDesc, tgtDesc;
  try {
    srcDesc = describe(sourceUrl);
    tgtDesc = describe(targetUrl);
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

  const quiet = { max: 2, prepare: false, onnotice: () => {} };
  const src = postgres(sourceUrl, quiet);
  const dst = postgres(targetUrl, quiet);

  try {
    // Contagens da origem (também prova que a origem responde).
    console.log("\nLinhas na origem:");
    const sourceCounts = {};
    for (const t of TABLES) {
      sourceCounts[t.name] = await countRows(src, t.name);
      console.log(`  ${t.name.padEnd(18)} ${sourceCounts[t.name]}`);
    }

    // --- Limpa o destino e recria o schema pelas migrations ----------------
    console.log("\nRecriando o schema no destino (migrations Drizzle)...");
    for (const t of [...TABLES].reverse()) {
      await dst.unsafe(`DROP TABLE IF EXISTS "${t.name}" CASCADE`);
    }
    await dst.unsafe(`DROP SCHEMA IF EXISTS drizzle CASCADE`);
    // A migration roda numa conexão separada e descartável: o migrator do
    // Drizzle altera os serializadores do cliente postgres.js que ele usa
    // (valores Date passam a quebrar em inserts comuns na mesma conexão).
    const dstMigrate = postgres(targetUrl, quiet);
    try {
      await migrate(drizzle(dstMigrate), { migrationsFolder: MIGRATIONS_DIR });
    } finally {
      await dstMigrate.end({ timeout: 5 });
    }

    // --- Copia os dados -----------------------------------------------------
    console.log("\nCopiando dados:");
    for (const t of TABLES) {
      const srcCols = await tableColumns(src, t.name);
      const dstCols = await tableColumns(dst, t.name);
      const dstTypes = new Map(dstCols.map((c) => [c.column_name, c.data_type]));
      const cols = srcCols.map((c) => c.column_name).filter((c) => dstTypes.has(c));
      if (cols.length === 0) {
        if (sourceCounts[t.name] > 0) fail(`Tabela ${t.name}: nenhuma coluna em comum entre origem e destino.`);
        console.log(`  ${t.name.padEnd(18)} 0 (sem colunas — tabela vazia)`);
        continue;
      }
      // Leitura: colunas de data/hora vêm como TEXTO (::text). O postgres.js
      // converteria para Date do JS, que só guarda milissegundos e truncaria
      // os microssegundos do Postgres na cópia.
      const srcTypes = new Map(srcCols.map((c) => [c.column_name, c.data_type]));
      const isDate = (c) => (srcTypes.get(c) || "").startsWith("timestamp") || srcTypes.get(c) === "date";
      const selectList = cols.map((c) => (isDate(c) ? `"${c}"::text AS "${c}"` : `"${c}"`)).join(", ");
      const rows = await src.unsafe(`SELECT ${selectList} FROM "${t.name}"`);
      // INSERT com parâmetros explícitos. Colunas json/jsonb vão com o valor
      // já parseado (objeto/array): é o postgres.js quem serializa para JSON.
      // Se mandássemos o JSON como string, ele serializaria a string de novo
      // e o destino guardaria um JSON "duplamente codificado".
      const colList = cols.map((c) => `"${c}"`).join(", ");
      const CHUNK = 200;
      for (let i = 0; i < rows.length; i += CHUNK) {
        const part = rows.slice(i, i + CHUNK);
        const params = [];
        const groups = part.map((row) => {
          const marks = cols.map((c) => {
            params.push(row[c]);
            return `$${params.length}`;
          });
          return `(${marks.join(", ")})`;
        });
        await dst.unsafe(
          `INSERT INTO "${t.name}" (${colList}) VALUES ${groups.join(", ")}`,
          params
        );
      }
      if (t.serial) {
        const [m] = await dst`SELECT max(id) AS max_id FROM ${dst(t.name)}`;
        if (m && m.max_id != null) {
          await dst`SELECT setval(pg_get_serial_sequence(${t.name}, 'id'), ${m.max_id}, true)`;
        }
      }
      console.log(`  ${t.name.padEnd(18)} ${rows.length} copiadas`);
    }

    // --- Conferência final ---------------------------------------------------
    console.log("\nConferência (origem x destino):");
    let divergences = 0;
    for (const t of TABLES) {
      const targetCount = await countRows(dst, t.name);
      const ok = targetCount === sourceCounts[t.name];
      if (!ok) divergences++;
      console.log(
        `  ${t.name.padEnd(18)} ${String(sourceCounts[t.name]).padStart(6)} x ${String(targetCount).padEnd(6)} ${ok ? "OK" : "DIVERGIU"}`
      );
    }
    if (divergences > 0) {
      fail(`${divergences} tabela(s) com contagem diferente. A migração NÃO é confiável — investigue antes de usar o destino.`);
    }
    console.log("\nMigração concluída: todas as contagens batem.");
  } finally {
    await src.end({ timeout: 5 });
    await dst.end({ timeout: 5 });
  }
}

main().catch((e) => {
  console.error(`\nERRO: ${e?.message || e}`);
  process.exit(1);
});
