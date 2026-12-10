// Núcleo da migração de dados entre dois bancos Postgres do Publix.
//
// Usado por:
// - scripts/migrate-db.mjs (CLI local, com --yes e a trava extra de não
//   apagar o DATABASE_URL do ambiente);
// - app/api/admin/migrate-db (rota temporária da virada Neon -> Supabase,
//   protegida pelo CRON_SECRET, que chama com dropTargetFirst: false).
//
// O que a cópia faz:
//   1. Garante o schema no DESTINO aplicando as migrations Drizzle.
//   2. Copia TODAS as tabelas da ORIGEM, na ordem das dependências,
//      preservando IDs e a ordem dos registros.
//   3. Reajusta as sequences (serial) para o maior ID copiado.
//   4. Confere a contagem de linhas de cada tabela (origem x destino) e
//      termina com erro se qualquer uma divergir.
//
// Modos de preparo do destino:
// - dropTargetFirst: true (script): APAGA as tabelas do destino e recria o
//   schema do zero — rodar de novo é seguro e idempotente.
// - dropTargetFirst: false (rota da virada): NUNCA apaga. Se o destino já
//   tiver contas ou páginas (já migrado), recusa. Se tiver linhas em
//   qualquer outra tabela de conteúdo, também recusa, nomeando a tabela —
//   a única exceção é login_attempts (tentativas de login podem ser
//   gravadas no destino durante a janela da virada; as linhas de lá são
//   descartadas e as da origem copiadas por cima).
//
// Senhas nunca aparecem em retornos, erros ou logs: as mensagens usam só
// nomes de tabelas e contagens, e describeDatabase() omite a senha.

import { existsSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { EMBEDDED_MIGRATIONS } from "./migrations-embedded.mjs";

// Ordem de cópia: pais antes dos filhos (as referências são por inteiros,
// sem FK formal, mas a ordem mantém o destino íntegro a qualquer momento).
// `serial: true` = tem coluna id serial cuja sequence precisa de reajuste.
export const TABLES = [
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

// Recusa "de negócio" (destino já migrado, URLs iguais, schema parcial...).
// A rota responde 409 para esta classe; erros inesperados viram 500.
export class MigrationRefusal extends Error {
  constructor(message) {
    super(message);
    this.name = "MigrationRefusal";
    this.refusal = true;
  }
}

// Representação segura da URL (sem senha) para logs e comparações.
export function describeDatabase(raw) {
  const u = new URL(raw);
  return `${u.protocol}//${decodeURIComponent(u.username)}@${u.hostname}:${u.port || "5432"}${u.pathname}`;
}

// Dois endereços apontam para o mesmo banco? (host, porta, banco e usuário)
export function sameDatabase(a, b) {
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

// Remove o parâmetro "pgbouncer" (de outro cliente) para o postgres.js não
// repassá-lo ao servidor — mesma regra de lib/db.ts.
function cleanUrl(raw) {
  try {
    const u = new URL(raw);
    u.searchParams.delete("pgbouncer");
    return u.toString();
  } catch {
    return raw;
  }
}

// Opções do cliente postgres.js. Espelha lib/db.ts: prepare: false (pooler
// em modo transação) e SSL ligado para os hosts do Supabase quando a URL
// não define sslmode (o pooler deles exige TLS e a URL não declara).
function clientOptions(raw) {
  const opts = { max: 2, prepare: false, onnotice: () => {} };
  try {
    const u = new URL(raw);
    if (!u.searchParams.has("sslmode") && !u.searchParams.has("ssl")) {
      const host = u.hostname.toLowerCase();
      if (host.endsWith(".supabase.co") || host.endsWith(".supabase.com")) {
        opts.ssl = "require";
      }
    }
  } catch {
    /* URL inválida: o driver acusa o erro na conexão. */
  }
  return opts;
}

function connect(raw) {
  return postgres(cleanUrl(raw), clientOptions(raw));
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

async function existingTables(sql) {
  const rows = await sql`
    SELECT table_name FROM information_schema.tables
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`;
  return new Set(rows.map((r) => r.table_name));
}

// Aplica as migrations Drizzle no destino. Roda numa conexão separada e
// descartável: o migrator do Drizzle altera os serializadores do cliente
// postgres.js que ele usa (valores Date passam a quebrar em inserts comuns
// na mesma conexão).
async function applyMigrations(targetUrl, migrationsDir) {
  const conn = connect(targetUrl);
  try {
    if (migrationsDir && existsSync(path.join(migrationsDir, "meta", "_journal.json"))) {
      await migrate(drizzle(conn), { migrationsFolder: migrationsDir });
    } else {
      // Pacote serverless sem a pasta drizzle/: aplica as migrations
      // embutidas, espelhando o que o migrator do Drizzle faria (mesma
      // tabela de controle, mesmos hashes sha256 dos arquivos SQL).
      await conn.unsafe(`CREATE SCHEMA IF NOT EXISTS "drizzle"`);
      await conn.unsafe(
        `CREATE TABLE IF NOT EXISTS "drizzle"."__drizzle_migrations" ` +
          `(id SERIAL PRIMARY KEY, hash text NOT NULL, created_at bigint)`
      );
      const applied = await conn.unsafe(
        `SELECT hash FROM "drizzle"."__drizzle_migrations"`
      );
      const done = new Set(applied.map((r) => r.hash));
      for (const entry of EMBEDDED_MIGRATIONS) {
        if (done.has(entry.hash)) continue;
        const statements = entry.sql
          .split("--> statement-breakpoint")
          .map((s) => s.trim())
          .filter(Boolean);
        await conn.begin(async (tx) => {
          for (const stmt of statements) await tx.unsafe(stmt);
          await tx.unsafe(
            `INSERT INTO "drizzle"."__drizzle_migrations" (hash, created_at) VALUES ($1, $2)`,
            [entry.hash, entry.when]
          );
        });
      }
    }
  } finally {
    await conn.end({ timeout: 5 });
  }
}

/**
 * Copia todos os dados da origem para o destino.
 *
 * @param {object} opts
 * @param {string} opts.sourceUrl URL do banco de origem (leitura).
 * @param {string} opts.targetUrl URL do banco de destino (escrita).
 * @param {string} opts.migrationsDir Pasta das migrations Drizzle.
 * @param {boolean} [opts.dropTargetFirst] true = apaga e recria o destino
 *   (script); false = modo protegido da virada (recusa se já houver dados).
 * @param {(msg: string) => void} [opts.log] Progresso (só tabelas/contagens).
 * @returns {Promise<{ tables: { name: string, source: number, target: number }[],
 *   totalSource: number, totalTarget: number }>}
 */
export async function runMigration({ sourceUrl, targetUrl, migrationsDir, dropTargetFirst = false, log = () => {} }) {
  if (!sourceUrl) throw new MigrationRefusal("URL do banco de origem não informada.");
  if (!targetUrl) throw new MigrationRefusal("URL do banco de destino não informada.");
  try {
    new URL(sourceUrl);
    new URL(targetUrl);
  } catch {
    throw new MigrationRefusal("A URL de origem ou a de destino não é uma URL válida.");
  }
  if (!migrationsDir) throw new MigrationRefusal("Pasta de migrations não informada.");
  if (sameDatabase(sourceUrl, targetUrl)) {
    throw new MigrationRefusal("O destino é o MESMO banco da origem. Migração cancelada.");
  }

  const src = connect(sourceUrl);
  const dst = connect(targetUrl);
  try {
    // Contagens da origem (também prova que a origem responde).
    const sourceCounts = {};
    for (const t of TABLES) {
      sourceCounts[t.name] = await countRows(src, t.name);
    }

    // --- Preparo do destino -------------------------------------------------
    if (dropTargetFirst) {
      for (const t of [...TABLES].reverse()) {
        await dst.unsafe(`DROP TABLE IF EXISTS "${t.name}" CASCADE`);
      }
      await dst.unsafe(`DROP SCHEMA IF EXISTS drizzle CASCADE`);
      await applyMigrations(targetUrl, migrationsDir);
    } else {
      const present = await existingTables(dst);
      const have = TABLES.filter((t) => present.has(t.name)).length;
      if (have === 0) {
        await applyMigrations(targetUrl, migrationsDir);
      } else if (have < TABLES.length) {
        throw new MigrationRefusal(
          `O destino tem um schema parcial (${have} de ${TABLES.length} tabelas). ` +
            "Use um projeto/banco limpo para a virada — nada foi copiado."
        );
      }
      // Schema completo já presente (ex.: criado pelo "Criar/verificar
      // tabelas" do painel): segue sem reaplicar migrations.

      // Trava da virada: destino com dados = já migrado (ou em uso).
      for (const t of TABLES) {
        if (t.name === "login_attempts") continue; // exceção tratada na cópia
        const n = await countRows(dst, t.name);
        if (n > 0) {
          if (t.name === "accounts" || t.name === "pages") {
            throw new MigrationRefusal(
              "O destino já tem contas/páginas — ele já foi migrado (ou já está em uso). Nada foi copiado, para não duplicar."
            );
          }
          throw new MigrationRefusal(
            `O destino já tem ${n} linha(s) na tabela ${t.name}. Para a virada ser segura, o destino precisa estar vazio — nada foi copiado.`
          );
        }
      }
    }

    // --- Cópia ---------------------------------------------------------------
    for (const t of TABLES) {
      if (!dropTargetFirst && t.name === "login_attempts") {
        // Janela da virada: logins no banco novo podem ter gravado
        // tentativas lá. São registros transitórios — descarta e copia os
        // da origem por cima.
        await dst`DELETE FROM ${dst(t.name)}`;
      }
      const srcCols = await tableColumns(src, t.name);
      const dstCols = await tableColumns(dst, t.name);
      const dstTypes = new Map(dstCols.map((c) => [c.column_name, c.data_type]));
      const cols = srcCols.map((c) => c.column_name).filter((c) => dstTypes.has(c));
      if (cols.length === 0) {
        if (sourceCounts[t.name] > 0) {
          throw new Error(`Tabela ${t.name}: nenhuma coluna em comum entre origem e destino.`);
        }
        log(`${t.name}: 0 (sem colunas — tabela vazia)`);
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
        await dst.unsafe(`INSERT INTO "${t.name}" (${colList}) VALUES ${groups.join(", ")}`, params);
      }
      if (t.serial) {
        const [m] = await dst`SELECT max(id) AS max_id FROM ${dst(t.name)}`;
        if (m && m.max_id != null) {
          await dst`SELECT setval(pg_get_serial_sequence(${t.name}, 'id'), ${m.max_id}, true)`;
        }
      }
      log(`${t.name}: ${rows.length} copiadas`);
    }

    // --- Conferência final ---------------------------------------------------
    const tables = [];
    let totalSource = 0;
    let totalTarget = 0;
    let divergences = 0;
    for (const t of TABLES) {
      const targetCount = await countRows(dst, t.name);
      if (targetCount !== sourceCounts[t.name]) divergences++;
      tables.push({ name: t.name, source: sourceCounts[t.name], target: targetCount });
      totalSource += sourceCounts[t.name];
      totalTarget += targetCount;
    }
    if (divergences > 0) {
      throw new Error(
        `${divergences} tabela(s) com contagem diferente entre origem e destino. A migração NÃO é confiável — investigue antes de usar o destino.`
      );
    }
    return { tables, totalSource, totalTarget };
  } finally {
    await src.end({ timeout: 5 }).catch(() => {});
    await dst.end({ timeout: 5 }).catch(() => {});
  }
}
