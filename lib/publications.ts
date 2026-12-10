import { and, asc, eq, lte } from "drizzle-orm";
import { getDb, schema } from "./db";
import { getSetting, setSetting } from "./settings";
import { ensurePostCommentColumns } from "./ensure-schema";

// Pausa global das publicações: com a pausa LIGADA, o robô NÃO publica
// posts novos (nem vencidos) e o "Publicar Agora" também segura — os posts
// ficam na fila como "agendado" até o usuário retomar. Comentários
// pendentes de posts já publicados, segundos comentários e exclusões
// programadas continuam rodando (são de posts que já estão no ar).
export const PUBLICATIONS_PAUSED_KEY = "publications_paused";

export async function getPublicationsPaused(): Promise<boolean> {
  return (await getSetting(PUBLICATIONS_PAUSED_KEY)) === "1";
}

export async function setPublicationsPaused(paused: boolean): Promise<void> {
  await setSetting(PUBLICATIONS_PAUSED_KEY, paused ? "1" : "0");
}

// Plano de reagendamento dos vencidos (função pura, testável): desloca
// TODOS os posts pelo mesmo intervalo — a diferença entre o post mais
// antigo e "agora" — preservando os intervalos entre eles e a ordem.
export function planReschedule<T extends { scheduledAt: Date }>(
  posts: T[],
  now: Date
): { at: Date; post: T }[] {
  if (!posts.length) return [];
  const min = Math.min(...posts.map((p) => p.scheduledAt.getTime()));
  const deltaMs = now.getTime() - min;
  return posts.map((p) => ({ post: p, at: new Date(p.scheduledAt.getTime() + deltaMs) }));
}

// Reagenda os posts vencidos (agendados com horário no passado) para
// começarem a partir de agora, mantendo intervalos e ordem. Devolve
// quantos posts foram movidos.
export async function rescheduleOverduePosts(now: Date = new Date()): Promise<number> {
  await ensurePostCommentColumns();
  const db = getDb();
  const overdue = await db
    .select()
    .from(schema.posts)
    .where(and(eq(schema.posts.status, "agendado"), lte(schema.posts.scheduledAt, now)))
    .orderBy(asc(schema.posts.scheduledAt), asc(schema.posts.id));
  const plan = planReschedule(overdue, now);
  for (const item of plan) {
    await db
      .update(schema.posts)
      .set({ scheduledAt: item.at })
      .where(eq(schema.posts.id, item.post.id));
  }
  return plan.length;
}

export async function countOverduePosts(now: Date = new Date()): Promise<number> {
  await ensurePostCommentColumns();
  const db = getDb();
  const rows = await db
    .select({ id: schema.posts.id })
    .from(schema.posts)
    .where(and(eq(schema.posts.status, "agendado"), lte(schema.posts.scheduledAt, now)));
  return rows.length;
}
