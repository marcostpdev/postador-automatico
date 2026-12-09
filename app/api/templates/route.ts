import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireAuth } from "@/lib/auth";

// Modelos de legenda/comentário salvos pelo usuário (botões "Modelos" /
// "Salvar modelo" do Agendar Post).
export async function GET() {
  const denied = await requireAuth();
  if (denied) return denied;
  const db = getDb();
  const templates = await db.select().from(schema.templates).orderBy(desc(schema.templates.createdAt));
  return Response.json({ ok: true, templates });
}

export async function POST(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const body = await req.json().catch(() => ({}));
  const db = getDb();
  if (body.deleteId) {
    await db.delete(schema.templates).where(eq(schema.templates.id, Number(body.deleteId)));
    return Response.json({ ok: true });
  }
  const name = String(body.name || "").trim();
  if (!name) {
    return Response.json({ ok: false, error: "Dê um nome ao modelo." }, { status: 400 });
  }
  const [template] = await db.insert(schema.templates).values({
    name,
    message: String(body.message || ""),
    firstComment: body.firstComment ? String(body.firstComment) : null,
  }).returning();
  return Response.json({ ok: true, template });
}
