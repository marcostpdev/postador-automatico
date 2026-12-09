import { describe, it, expect } from "vitest";
import { MetaClient } from "@/lib/meta";
import { planNextRepeat, isDue } from "@/lib/schedule";

// Simula, com a Graph API falsa, a sequência que lib/robot.ts executa para um
// post vencido com 1º comentário e repetição: publicar -> comentar -> planejar
// a próxima ocorrência. (O robô em si usa o banco via Drizzle; aqui testamos
// as peças que ele encadeia, sem banco e sem rede real.)
describe("fluxo do robô (simulado)", () => {
  it("post vencido: publica, comenta e agenda repetição", async () => {
    const calls: string[] = [];
    const fn = async (url: string, opts: any = {}) => {
      const u = new URL(url);
      calls.push(`${opts.method || "GET"} ${u.pathname}`);
      if (u.pathname.endsWith("/feed")) return new Response(JSON.stringify({ id: "PG_777" }));
      if (u.pathname.endsWith("/comments")) return new Response(JSON.stringify({ id: "CM_1" }));
      return new Response(JSON.stringify({ error: { message: "rota inesperada", code: 404 } }), { status: 404 });
    };
    const meta = new MetaClient(fn as any, "https://graph.facebook.com/v21.0");
    const post = {
      scheduledAt: new Date("2026-12-10T09:00:00"),
      message: "Bom dia!",
      firstComment: "Link na bio!",
      repeatEveryDays: 7,
      repeatUntil: new Date("2027-01-31"),
    };
    const now = new Date("2026-12-10T09:05:00");
    expect(isDue(post.scheduledAt, now)).toBe(true);
    const fbId = await meta.publishFeed("PG", "TOKEN", { message: post.message });
    await meta.comment(fbId, "TOKEN", { message: post.firstComment });
    const next = planNextRepeat({ scheduledAt: post.scheduledAt, everyDays: post.repeatEveryDays, until: post.repeatUntil });
    expect(fbId).toBe("PG_777");
    expect(next?.getDate()).toBe(17);
    expect(calls).toEqual(["POST /v21.0/PG/feed", "POST /v21.0/PG_777/comments"]);
  });
});
