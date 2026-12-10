import path from "node:path";
import { checkCronSecret } from "@/lib/cron-auth";
// @ts-ignore — núcleo em JavaScript compartilhado com scripts/migrate-db.mjs
import { runMigration, MigrationRefusal } from "@/lib/db-migrate.mjs";

// Rota TEMPORÁRIA da virada de banco (Neon -> Supabase). Ver "Migração do
// banco" no README. Ela é removida num commit seguinte à virada, junto com
// a variável OLD_DATABASE_URL.
//
// Como funciona:
// - Autenticação: a MESMA do robô — "Authorization: Bearer <CRON_SECRET>"
//   (checkCronSecret também aceita ?secret=, como em /api/cron).
// - Origem: OLD_DATABASE_URL (a string atual do Neon, gravada na Vercel só
//   para a virada). Destino: DATABASE_URL (já apontando para o Supabase).
// - A cópia (lib/db-migrate.mjs) cria o schema no destino pelas migrations,
//   copia as 14 tabelas preservando IDs e confere as contagens. Se o
//   destino já tiver contas/páginas (já migrado), RECUSA — nada duplica.
// - As URLs e as senhas NUNCA aparecem na resposta nem em mensagens de
//   erro: safeMessage() apaga qualquer ocorrência antes de devolver.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Apaga da mensagem qualquer trecho que seja uma das URLs ou a senha delas.
function safeMessage(e: unknown, urls: string[]): string {
  let msg = (e as any)?.message || "Erro inesperado na migração.";
  const secrets: string[] = [];
  for (const u of urls) {
    if (!u) continue;
    secrets.push(u);
    try {
      const parsed = new URL(u);
      const pass = decodeURIComponent(parsed.password || "");
      if (pass) secrets.push(pass);
    } catch {
      /* URL inválida não tem senha para vazar. */
    }
  }
  for (const s of secrets) {
    if (s) msg = msg.split(s).join("•••");
  }
  return msg;
}

export async function POST(req: Request) {
  if (!checkCronSecret(req)) {
    return Response.json({ ok: false, error: "Não autorizado." }, { status: 401 });
  }

  const sourceUrl = process.env.OLD_DATABASE_URL || "";
  const targetUrl = process.env.DATABASE_URL || "";
  if (!sourceUrl) {
    return Response.json(
      {
        ok: false,
        error:
          "OLD_DATABASE_URL não está configurada na Vercel. Grave a connection string ATUAL (a do Neon) nessa variável, faça redeploy e chame a rota de novo. Nada foi feito.",
      },
      { status: 400 }
    );
  }
  if (!targetUrl) {
    return Response.json(
      {
        ok: false,
        error:
          "DATABASE_URL não está configurada. Ela precisa apontar para o banco NOVO (pooler do Supabase) antes da virada. Nada foi feito.",
      },
      { status: 400 }
    );
  }

  try {
    const result: any = await runMigration({
      sourceUrl,
      targetUrl,
      migrationsDir: path.join(process.cwd(), "drizzle"),
      dropTargetFirst: false,
    });
    const tables: Record<string, { source: number; target: number }> = {};
    for (const t of result.tables) tables[t.name] = { source: t.source, target: t.target };
    return Response.json({
      ok: true,
      tables,
      totalSource: result.totalSource,
      totalTarget: result.totalTarget,
    });
  } catch (e: any) {
    if (e instanceof MigrationRefusal || e?.refusal) {
      return Response.json(
        { ok: false, error: safeMessage(e, [sourceUrl, targetUrl]) },
        { status: 409 }
      );
    }
    return Response.json(
      { ok: false, error: safeMessage(e, [sourceUrl, targetUrl]) },
      { status: 500 }
    );
  }
}
