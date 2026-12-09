import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireAuth } from "@/lib/auth";

export async function GET() {
  const denied = await requireAuth();
  if (denied) return denied;
  const db = getDb();
  const rules = await db.select().from(schema.autoRules);
  return Response.json({ ok: true, rules });
}

export async function POST(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const body = await req.json().catch(() => ({}));
  const db = getDb();
  if (body.deleteId) {
    await db.delete(schema.autoRules).where(eq(schema.autoRules.id, Number(body.deleteId)));
    return Response.json({ ok: true });
  }
  if (body.id && body.toggle !== undefined) {
    await db.update(schema.autoRules).set({ active: !!body.toggle }).where(eq(schema.autoRules.id, Number(body.id)));
    return Response.json({ ok: true });
  }
  // Full form mapping
  const name = body.name !== undefined ? String(body.name || "").trim() : undefined;
  const keywordsRaw = body.keywords !== undefined ? body.keywords : body.keyword;
  const keyword = keywordsRaw !== undefined ? String(keywordsRaw || "").trim() : undefined;
  const dmRaw = body.dmMessage !== undefined ? body.dmMessage : body.reply;
  const reply = dmRaw !== undefined ? String(dmRaw || "") : undefined;
  const publicReplies = body.publicReplies !== undefined ? (body.publicReplies ? String(body.publicReplies) : null) : undefined;

  if (body.id && body.update) {
    const updates: any = {};
    if (name !== undefined) updates.name = name || null;
    if (body.pageId !== undefined) updates.pageId = body.pageId ? Number(body.pageId) : null;
    if (body.listenOn !== undefined) updates.listenOn = String(body.listenOn);
    if (keyword !== undefined) updates.keyword = keyword;
    if (reply !== undefined) updates.reply = reply;
    if (publicReplies !== undefined) updates.publicReplies = publicReplies;
    if (body.stage2Keywords !== undefined) updates.stage2Keywords = body.stage2Keywords ? String(body.stage2Keywords) : null;
    if (body.stage2Button !== undefined) updates.stage2Button = body.stage2Button ? String(body.stage2Button) : null;
    if (body.stage2Message !== undefined) updates.stage2Message = body.stage2Message ? String(body.stage2Message) : null;
    if (body.trackClicks !== undefined) updates.trackClicks = !!body.trackClicks;
    // validation for update if fields present
    if ((keyword !== undefined && !keyword) || (name !== undefined && !name)) {
      return Response.json({ ok: false, error: "Nome e pelo menos uma palavra-chave são obrigatórios." }, { status: 400 });
    }
    if (reply !== undefined && publicReplies !== undefined) {
      if (!reply.trim() && !(publicReplies||"").trim()) return Response.json({ ok: false, error: "Preencha a mensagem da DM ou a roleta de respostas públicas." }, { status: 400 });
    }
    const [rule] = await db.update(schema.autoRules).set(updates).where(eq(schema.autoRules.id, Number(body.id))).returning();
    return Response.json({ ok: true, rule });
  }

  // Create: support legacy {keyword, reply} and full form
  const finalName = name || "";
  const finalKeyword = keyword || "";
  const finalReply = reply || "";
  const finalPublic = publicReplies || "";
  // For legacy callers, name may be empty - only enforce when full form fields present? Task says validation: name and at least one keyword required.
  // To keep compat, if name field was sent (full form) enforce; if legacy without name, still require keyword and (reply or public)
  if (body.name !== undefined && !finalName) return Response.json({ ok: false, error: "Preencha o nome da regra." }, { status: 400 });
  if (!finalKeyword) return Response.json({ ok: false, error: "Preencha pelo menos uma palavra-chave." }, { status: 400 });
  if (!finalReply.trim() && !String(finalPublic||"").trim()) return Response.json({ ok: false, error: "Preencha a mensagem da DM ou a roleta de respostas públicas." }, { status: 400 });

  const [rule] = await db.insert(schema.autoRules).values({
    pageId: body.pageId ? Number(body.pageId) : null,
    name: finalName || null,
    keyword: finalKeyword,
    reply: finalReply,
    listenOn: body.listenOn ? String(body.listenOn) : "comentario",
    publicReplies: finalPublic ? String(finalPublic) : null,
    stage2Keywords: body.stage2Keywords ? String(body.stage2Keywords) : null,
    stage2Button: body.stage2Button ? String(body.stage2Button) : null,
    stage2Message: body.stage2Message ? String(body.stage2Message) : null,
    trackClicks: !!body.trackClicks,
    active: true,
  }).returning();
  return Response.json({ ok: true, rule });
}
