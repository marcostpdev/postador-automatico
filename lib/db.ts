import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

// Conexão preguiçosa: nada é conectado no import (o build não precisa de banco).
let _db: ReturnType<typeof drizzle<typeof schema>> | null = null;

// A URL pode vir de qualquer Postgres (Neon, Supabase ou outro): o app só
// depende de DATABASE_URL. Dois cuidados para funcionar atrás de pooler em
// modo transação (ex.: Supabase, porta 6543):
// - prepare: false — prepared statements não sobrevivem ao modo transação;
// - o parâmetro "pgbouncer" da URL é coisa de outro cliente (Prisma) e é
//   removido para o postgres.js não repassá-lo ao servidor.
export function normalizeUrl(raw: string): string {
  try {
    const u = new URL(raw);
    u.searchParams.delete("pgbouncer");
    return u.toString();
  } catch {
    return raw; // URL inválida: o driver acusa o erro na conexão.
  }
}

// Alguns provedores exigem TLS mas a URL deles não traz sslmode (é o caso do
// pooler do Supabase, que recusa conexão sem criptografia). Nesses hosts,
// ligamos o SSL aqui; se a URL já definir sslmode/ssl, ela manda.
export function needsSsl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.searchParams.has("sslmode") || u.searchParams.has("ssl")) return false;
    const host = u.hostname.toLowerCase();
    return host.endsWith(".supabase.co") || host.endsWith(".supabase.com");
  } catch {
    return false;
  }
}

export function getDb() {
  if (_db) return _db;
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL não configurada. Defina a variável de ambiente com a connection string do Postgres."
    );
  }
  const client = postgres(normalizeUrl(url), {
    max: 5,
    prepare: false,
    ...(needsSsl(url) ? { ssl: "require" as const } : {}),
  });
  _db = drizzle(client, { schema });
  return _db;
}

export { schema };
