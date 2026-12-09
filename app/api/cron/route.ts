import { runRobot } from "@/lib/robot";
import { checkCronSecret } from "@/lib/cron-auth";

// Rota do robô publicador.
//
// Quem chama (a cada 5 minutos): um agendador externo gratuito
// (ex.: cron-job.org) — ver "Robô automático" em Configurações e no README.
// O Vercel Cron também pode chamar (reserva diária no vercel.json).
//
// Autenticação obrigatória pelo CRON_SECRET, via cabeçalho
// "Authorization: Bearer <CRON_SECRET>" ou via "?secret=<CRON_SECRET>".
// Sem segredo ou com segredo errado: 401 e nada é executado.
async function handle(req: Request) {
  if (!checkCronSecret(req)) {
    return Response.json({ ok: false, error: "Não autorizado." }, { status: 401 });
  }
  try {
    const result = await runRobot();
    // Resumo curto da execução (sem detalhes internos e sem segredos).
    return Response.json({
      ok: true,
      published: result.published,
      failed: result.failed,
      comments: result.comments,
      secondComments: result.secondComments,
      repeats: result.repeats,
    });
  } catch (e: any) {
    return Response.json({ ok: false, error: e?.message || "Erro no robô." }, { status: 500 });
  }
}

export async function GET(req: Request) {
  return handle(req);
}

export async function POST(req: Request) {
  return handle(req);
}
