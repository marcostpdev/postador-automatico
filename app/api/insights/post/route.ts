import { getDb, schema } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { MetaClient } from "@/lib/meta";
import { eq } from "drizzle-orm";

export async function GET(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const url = new URL(req.url);
  const postId = Number(url.searchParams.get("postId") || 0);
  if (!postId) return Response.json({ ok: false, error: "Informe o post." }, { status: 400 });
  const db = getDb();
  const rows = await db.select().from(schema.posts).where(eq(schema.posts.id, postId)).limit(1);
  const post = rows[0];
  if (!post) return Response.json({ ok: false, error: "Post não encontrado." }, { status: 404 });
  if (!post.fbPostId) return Response.json({ ok: false, error: "Este post ainda não foi publicado." }, { status: 400 });
  const pages = await db.select().from(schema.pages).where(eq(schema.pages.id, post.pageId)).limit(1);
  const page = pages[0];
  if (!page?.pageToken) return Response.json({ ok: false, error: "Página sem token para ler as métricas." }, { status: 400 });
  const meta = new MetaClient();
  const metrics = await meta.postInsights(post.fbPostId, page.pageToken);
  return Response.json({ ok: true, metrics, post, pageName: page.name });
}
