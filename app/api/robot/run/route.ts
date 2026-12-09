import { requireAuth } from "@/lib/auth";
import { runRobot } from "@/lib/robot";

// Disparo manual do robô a partir do painel (botão no Dashboard/Fila).
export async function POST() {
  const denied = await requireAuth();
  if (denied) return denied;
  try {
    const result = await runRobot();
    return Response.json({ ok: true, ...result });
  } catch (e: any) {
    return Response.json({ ok: false, error: e?.message || "Erro no robô." }, { status: 500 });
  }
}
