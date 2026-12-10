import { requireAuth } from "@/lib/auth";
import { rescheduleOverduePosts } from "@/lib/publications";

// Reagenda todos os posts vencidos da fila para começarem a partir de
// agora, mantendo os intervalos entre eles e a ordem de postagem.
export async function POST() {
  const denied = await requireAuth();
  if (denied) return denied;
  const rescheduled = await rescheduleOverduePosts();
  return Response.json({ ok: true, rescheduled });
}
