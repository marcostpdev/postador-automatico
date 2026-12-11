import { asc, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { getSetting } from "@/lib/settings";
import { nextGridSlot, nextGridSlotZoned, nextSlot } from "@/lib/schedule";
import { publishPostsNow } from "@/lib/robot";
import { ensurePostCommentColumns } from "@/lib/ensure-schema";
import { parsePanelDateTime, pastScheduleError } from "@/lib/datetime";
import {
  resolveFirstComment, sanitizeCommentDelayMinutes, sanitizeCommentDeleteAfterMinutes,
} from "@/lib/first-comment";

// "Publicar Agora" publica de verdade dentro desta requisição (várias
// chamadas à Meta, ~3 s cada): damos o maior tempo de função disponível.
export const maxDuration = 60;

export async function GET() {
  const denied = await requireAuth();
  if (denied) return denied;
  await ensurePostCommentColumns();
  const db = getDb();
  const rows = await db.select().from(schema.posts).orderBy(desc(schema.posts.scheduledAt)).limit(500);
  const pages = await db.select().from(schema.pages);
  const pageName = new Map(pages.map((p) => [p.id, p.name]));
  return Response.json({ ok: true, posts: rows.map((p) => ({ ...p, pageName: pageName.get(p.pageId) || `#${p.pageId}` })) });
}

// deleteAfter: { kind: "days", days } | { kind: "minutes", minutes } |
// { kind: "at", at } → deleteAt do post.
function deleteAtFrom(scheduledAt: Date, raw: any): Date | null {
  if (!raw || typeof raw !== "object") return null;
  if (raw.kind === "days") {
    const days = Number(raw.days);
    if (!isFinite(days)) return null;
    return new Date(scheduledAt.getTime() + days * 86400000);
  }
  if (raw.kind === "minutes") {
    const minutes = Number(raw.minutes);
    if (!isFinite(minutes) || minutes <= 0) return null;
    return new Date(scheduledAt.getTime() + minutes * 60000);
  }
  if (raw.kind === "at") {
    return parsePanelDateTime(raw.at);
  }
  return null;
}

// republish: { offsetsMinutes: number[], deleteOffsetsMinutes?: (number|null)[] }
function parseRepublish(raw: any): { offsets: number[]; deleteOffsets: (number | null)[] } | null {
  if (!raw || !Array.isArray(raw.offsetsMinutes) || !raw.offsetsMinutes.length) return null;
  const offsets = raw.offsetsMinutes.map(Number).filter((n: number) => isFinite(n));
  if (!offsets.length) return null;
  const deleteOffsets = offsets.map((_: number, i: number) => {
    const v = Array.isArray(raw.deleteOffsetsMinutes) ? raw.deleteOffsetsMinutes[i] : null;
    return typeof v === "number" && isFinite(v) ? v : null;
  });
  return { offsets, deleteOffsets };
}

function hasValidSlots(slots: unknown): boolean {
  if (!slots || typeof slots !== "object") return false;
  return Object.values(slots as Record<string, unknown>).some(
    (arr) => Array.isArray(arr) && arr.some((t) => /^\d{1,2}:\d{2}$/.test(String(t).trim()))
  );
}

type Unit = {
  message: string;
  link: string | null;
  mediaUrls: string[];
  firstComment: string | null;
  firstCommentImage: string | null;
  firstCommentDelayMinutes: number;
  firstCommentDeleteAfterMinutes: number | null;
  secondComment: string | null;
  secondCommentDelayMinutes: number | null;
  secondCommentAt: string | null;
  scheduledAt: string | null;
  deleteAfter?: any;
  republish?: any;
};

function unitFrom(src: any, fallbackSecondCommentAt: string | null = null): Unit {
  return {
    message: String(src?.message || ""),
    link: src?.link ? String(src.link) : null,
    mediaUrls: Array.isArray(src?.mediaUrls) ? src.mediaUrls.map(String).slice(0, 10) : [],
    firstComment: src?.firstComment ? String(src.firstComment) : null,
    firstCommentImage: src?.firstCommentImage ? String(src.firstCommentImage) : null,
    firstCommentDelayMinutes: sanitizeCommentDelayMinutes(src?.firstCommentDelayMinutes),
    firstCommentDeleteAfterMinutes: sanitizeCommentDeleteAfterMinutes(src?.firstCommentDeleteAfterMinutes),
    secondComment: src?.secondComment ? String(src.secondComment) : null,
    secondCommentDelayMinutes: src?.secondCommentDelayMinutes ? Number(src.secondCommentDelayMinutes) : null,
    secondCommentAt: src?.secondCommentAt ? String(src.secondCommentAt) : fallbackSecondCommentAt,
    scheduledAt: src?.scheduledAt ? String(src.scheduledAt) : null,
    deleteAfter: src?.deleteAfter,
    republish: src?.republish,
  };
}

function secondCommentAtFor(unit: Unit, t: Date, shiftMs = 0): Date | null {
  if (!unit.secondComment) return null;
  if (unit.secondCommentDelayMinutes) return new Date(t.getTime() + unit.secondCommentDelayMinutes * 60000);
  if (unit.secondCommentAt) {
    const d = parsePanelDateTime(unit.secondCommentAt);
    return d ? new Date(d.getTime() + shiftMs) : null;
  }
  return null;
}

// Cria posts: único, em lote (várias páginas/horários), por itens
// (lote/compartilhar), com grade por página, exclusão programada e
// republicações. Todos os posts de uma chamada compartilham o batchId.
export async function POST(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const body = await req.json().catch(() => ({}));
  const pageIds: number[] = Array.isArray(body.pageIds) ? body.pageIds.map(Number).filter(Boolean) : [];
  if (!pageIds.length) return Response.json({ ok: false, error: "Escolha pelo menos uma Página." }, { status: 400 });
  await ensurePostCommentColumns();

  const db = getDb();
  const batchId = `lote-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const postType = ["feed", "reels", "story"].includes(body.postType) ? body.postType : "feed";
  const publishNow = body.publishNow === true;
  const useGrid = !!body.useGrid;
  const gridCount = Math.max(1, Number(body.gridCount || 1));

  // Unidades de conteúdo: modo itens (lote/compartilhar) ou post único.
  const itemsMode = Array.isArray(body.items) && body.items.length > 0;
  const units: Unit[] = itemsMode
    ? body.items.map((it: any) => unitFrom(it, body.secondCommentAt ? String(body.secondCommentAt) : null))
    : [unitFrom(body)];

  for (const unit of units) {
    if (!unit.message && !unit.mediaUrls.length && !unit.link) {
      return Response.json({ ok: false, error: "Escreva um texto, um link ou adicione mídia." }, { status: 400 });
    }
  }

  // Horários explícitos (só no modo de post único, valem para todas as páginas).
  let explicitTimes: Date[] | null = null;
  if (!itemsMode && Array.isArray(body.scheduledTimes) && body.scheduledTimes.length) {
    explicitTimes = body.scheduledTimes.map((t: string) => parsePanelDateTime(t)).filter((d: Date | null): d is Date => !!d);
  }

  // Horário vencido não entra: vale para agendar (único/lote/CSV/
  // compartilhar). Publicar Agora e grade de horários geram horários a
  // partir de agora, então ficam fora desta trava. A checagem é antes de
  // criar qualquer post, para um item vencido não deixar lote pela metade.
  if (!publishNow && !useGrid) {
    const chosen: (Date | null)[] = explicitTimes ?? units.map((u) => parsePanelDateTime(u.scheduledAt));
    for (const d of chosen) {
      const err = pastScheduleError(d);
      if (err) return Response.json({ ok: false, error: err }, { status: 400 });
    }
  }

  // Grade global (setting schedule_grid) — reserva quando a página não tem grade própria.
  let globalGrid: string[] | null = null;
  async function globalGridTimes(count: number): Promise<Date[]> {
    if (!globalGrid) {
      const gridRaw = (await getSetting("schedule_grid")) || "09:00,12:30,19:00";
      globalGrid = gridRaw.split(",").map((s: string) => s.trim()).filter(Boolean);
    }
    const times: Date[] = [];
    let cursor = new Date();
    for (let i = 0; i < count; i++) { cursor = nextSlot(globalGrid, cursor); times.push(new Date(cursor)); }
    return times;
  }

  // Horários da grade DA PÁGINA (primeira grade salva em schedule_grids);
  // sem grade válida, cai para a grade global.
  async function gridTimesForPage(pageId: number, count: number): Promise<Date[]> {
    const rows = await db.select().from(schema.scheduleGrids)
      .where(eq(schema.scheduleGrids.pageId, pageId))
      .orderBy(asc(schema.scheduleGrids.createdAt))
      .limit(1);
    const grid = rows[0];
    if (grid && hasValidSlots(grid.slots)) {
      const times: Date[] = [];
      let cursor = new Date();
      for (let i = 0; i < count; i++) { cursor = grid.timezone ? nextGridSlotZoned(grid.slots, cursor, grid.timezone) : nextGridSlot(grid.slots, cursor); times.push(new Date(cursor)); }
      return times;
    }
    return globalGridTimes(count);
  }

  const created: number[] = [];
  // Posts-base do "Publicar Agora" (não as cópias futuras de republicação):
  // são publicados de verdade ao final desta requisição. Só entra quem está
  // marcado para AGORA (tolerância de 30 s): com intervalo entre páginas, a
  // 1ª página sai na hora e as demais ficam agendadas pelo intervalo — o
  // resumo as conta em scheduledLater para a mensagem avisar.
  const immediateIds: number[] = [];
  const immediateCutoff = Date.now() + 30_000;
  async function createPost(pageId: number, unit: Unit, t: Date, deleteAt: Date | null, shiftMs: number, pageIndex = 0): Promise<number> {
    // Modo do 1º comentário (mesmo/variar/um por página): o texto final
    // DESTA página é resolvido aqui e gravado no post dela.
    const firstComment = resolveFirstComment({
      mode: body.firstCommentMode,
      base: unit.firstComment,
      variants: Array.isArray(body.firstCommentVariants) ? body.firstCommentVariants.map(String) : null,
      byPage: body.firstCommentByPage && typeof body.firstCommentByPage === "object" ? body.firstCommentByPage : null,
      pageId,
      pageIndex,
    });
    const [row] = await db.insert(schema.posts).values({
      pageId,
      message: unit.message,
      link: unit.link,
      mediaUrls: unit.mediaUrls,
      postType,
      scheduledAt: t,
      status: "agendado",
      batchId,
      deleteAt,
      firstComment,
      firstCommentImage: unit.firstCommentImage,
      firstCommentDelayMinutes: unit.firstCommentDelayMinutes || null,
      firstCommentDeleteAfterMinutes: unit.firstCommentDeleteAfterMinutes,
      secondComment: unit.secondComment,
      secondCommentAt: secondCommentAtFor(unit, t, shiftMs),
      repeatEveryDays: body.repeatEveryDays ? Number(body.repeatEveryDays) : null,
      repeatUntil: body.repeatUntil ? parsePanelDateTime(body.repeatUntil) : null,
      deleteAfterRepeat: !!body.deleteAfterRepeat,
    }).returning();
    created.push(row.id);
    return row.id;
  }

  // Intervalo entre páginas: a 1ª página sai no horário-base e as demais são
  // escalonadas por este intervalo, na ordem de seleção (cada post guarda o
  // seu próprio horário). Vale para o post único (pageIntervalSeconds) e
  // para itens/Compartilhar (shareIntervalSeconds; pageIntervalSeconds tem
  // prioridade se os dois vierem). 0 = na hora exata, todas juntas.
  const intervalSeconds = Math.max(0, Number(body.pageIntervalSeconds ?? body.shareIntervalSeconds ?? 0) || 0);
  let baseCount = 0;

  for (const unit of units) {
    const effDeleteAfter = unit.deleteAfter ?? body.deleteAfter;
    const effRepublish = parseRepublish(unit.republish ?? body.republish);
    for (let pi = 0; pi < pageIds.length; pi++) {
      const pageId = pageIds[pi];
      let times: Date[];
      if (publishNow) {
        times = [new Date()];
      } else if (explicitTimes) {
        times = explicitTimes;
      } else if (useGrid) {
        times = await gridTimesForPage(pageId, gridCount);
      } else if (unit.scheduledAt) {
        const d = parsePanelDateTime(unit.scheduledAt);
        times = d ? [d] : [];
      } else {
        times = [];
      }
      if (!times.length) return Response.json({ ok: false, error: "Defina o horário do post." }, { status: 400 });
      if (intervalSeconds) {
        times = times.map((t) => new Date(t.getTime() + intervalSeconds * 1000 * pi));
      }
      for (const t of times) {
        const baseId = await createPost(pageId, unit, t, deleteAtFrom(t, effDeleteAfter), 0, pi);
        baseCount++;
        if (publishNow && t.getTime() <= immediateCutoff) immediateIds.push(baseId);
        if (effRepublish) {
          for (let i = 0; i < effRepublish.offsets.length; i++) {
            const offsetMs = effRepublish.offsets[i] * 60000;
            const extraAt = new Date(t.getTime() + offsetMs);
            const delOff = effRepublish.deleteOffsets[i];
            const extraDeleteAt = delOff !== null && delOff !== undefined
              ? new Date(extraAt.getTime() + delOff * 60000)
              : null;
            await createPost(pageId, unit, extraAt, extraDeleteAt, offsetMs, pi);
          }
        }
      }
    }
  }
  // "Publicar Agora": publica os posts-base AGORA, nesta requisição, com a
  // mesma lógica do robô. Se o orçamento de tempo acabar (muitas páginas),
  // o restante fica "agendado" e vencido para o robô pegar no próximo ciclo
  // (pending). Quem foi escalonado pelo intervalo entre páginas NÃO é
  // pending: está agendado para o seu horário (scheduledLater). O resumo
  // abaixo diz exatamente isso ao usuário. Se a publicação imediata
  // explodir por inteiro, os posts seguem na fila para o robô.
  let publishNowSummary: { published: number; failed: number; pending: number; scheduledLater: number; paused?: boolean } | null = null;
  if (publishNow && baseCount) {
    const scheduledLater = baseCount - immediateIds.length;
    if (immediateIds.length) {
      try {
        const r = await publishPostsNow(immediateIds, { budgetMs: 45_000 });
        publishNowSummary = { published: r.published, failed: r.failed, pending: r.pending, scheduledLater, paused: r.paused };
      } catch {
        publishNowSummary = { published: 0, failed: 0, pending: immediateIds.length, scheduledLater };
      }
    } else {
      publishNowSummary = { published: 0, failed: 0, pending: 0, scheduledLater };
    }
  }
  return Response.json({ ok: true, created, batchId, ...(publishNowSummary ? { publishNow: publishNowSummary } : {}) });
}
