import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { generateCode, isValidHttpUrl, classifyDevice, referrerHost } from "@/lib/shorten";

export async function GET() {
  const denied = await requireAuth();
  if (denied) return denied;
  const db = getDb();
  const links = await db.select().from(schema.shortLinks);
  const clicks = await db.select().from(schema.linkClicks).catch(() => [] as any[]);
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const msDay = 86400000;
  let today=0,last7=0,last30=0;
  const byDayMap = new Map<string, number>();
  for (let i=29;i>=0;i--){ const d=new Date(startOfDay.getTime()-i*msDay); byDayMap.set(d.toISOString().slice(0,10),0); }
  const refMap=new Map<string,number>(); const devMap=new Map<string,number>(); const uniq=new Set<string>();
  for(const c of clicks as any[]){
    const t=new Date(c.clickedAt); const ts=t.getTime();
    if(ts>=startOfDay.getTime()) today++;
    if(ts>=now.getTime()-7*msDay) last7++;
    if(ts>=now.getTime()-30*msDay) last30++;
    const day=t.toISOString().slice(0,10); if(byDayMap.has(day)) byDayMap.set(day,(byDayMap.get(day)||0)+1);
    const host=referrerHost(c.referrer||null); refMap.set(host,(refMap.get(host)||0)+1);
    const dev=classifyDevice(c.userAgent||""); devMap.set(dev,(devMap.get(dev)||0)+1);
    if(c.userAgent) uniq.add(c.userAgent);
  }
  const total = links.reduce((a:any,l:any)=>a+(l.clicks||0),0);
  const stats={ today,last7,last30,total,uniqueVisitors:uniq.size, byDay:[...byDayMap.entries()].map(([day,clicks])=>({day,clicks})), referrers:[...refMap.entries()].map(([host,clicks])=>({host,clicks})).sort((a,b)=>b.clicks-a.clicks).slice(0,8), devices:[...devMap.entries()].map(([device,clicks])=>({device,clicks})).sort((a,b)=>b.clicks-a.clicks) };
  return Response.json({ ok: true, links, stats });
}

export async function POST(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const body = await req.json().catch(() => ({}));
  const db = getDb();
  if (body.deleteId) {
    await db.delete(schema.shortLinks).where(eq(schema.shortLinks.id, Number(body.deleteId)));
    return Response.json({ ok: true });
  }
  const url = String(body.url || "").trim();
  if (!isValidHttpUrl(url)) return Response.json({ ok: false, error: "Cole uma URL válida (começando com http:// ou https://)." }, { status: 400 });
  const tag = body.tag ? String(body.tag) : null;
  const expiresAt = body.expiresAt ? new Date(body.expiresAt) : null;
  if (body.customCode) {
    const code=String(body.customCode).trim();
    if (!/^[a-zA-Z0-9_-]{3,30}$/.test(code)) return Response.json({ ok:false, error:"Link personalizado inválido: use de 3 a 30 caracteres (letras, números, - ou _)." }, {status:400});
    const existing=await db.select().from(schema.shortLinks).where(eq(schema.shortLinks.code,code)).limit(1);
    if(existing.length) return Response.json({ ok:false, error:"Este link personalizado já existe. Escolha outro." }, {status:400});
    try{ const [link]=await db.insert(schema.shortLinks).values({code,url,tag,expiresAt: expiresAt && !isNaN(expiresAt.getTime())?expiresAt:null}).returning(); return Response.json({ok:true,link}); }catch{ return Response.json({ok:false,error:"Este link personalizado já existe. Escolha outro."},{status:400}); }
  }
  for (let i = 0; i < 5; i++) {
    const code = generateCode();
    try {
      const [link] = await db.insert(schema.shortLinks).values({ code, url, tag, expiresAt: expiresAt && !isNaN(expiresAt.getTime())?expiresAt:null }).returning();
      return Response.json({ ok: true, link });
    } catch {}
  }
  return Response.json({ ok: false, error: "Não foi possível gerar o código. Tente de novo." }, { status: 500 });
}
