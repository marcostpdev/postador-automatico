import crypto from "crypto";

// Autenticação da rota /api/cron (robô publicador).
//
// Quem chama:
// - Agendador externo gratuito (ex.: cron-job.org) a cada 5 minutos — caminho
//   principal, porque o Vercel Cron do plano Hobby é limitado.
// - Vercel Cron (reserva diária, ver vercel.json) — a Vercel envia o mesmo
//   CRON_SECRET no cabeçalho Authorization automaticamente.
//
// O segredo é aceito de duas formas:
// - Cabeçalho:  Authorization: Bearer <CRON_SECRET>
// - Parâmetro:  ?secret=<CRON_SECRET>   (agendadores gratuitos nem sempre
//   permitem cabeçalhos personalizados)
//
// Sem CRON_SECRET configurado no ambiente, NENHUMA chamada é autorizada
// (falha fechada): a rota nunca roda o robô sem segredo.
// O segredo nunca aparece em respostas, logs ou páginas do painel em texto
// aberto (no painel ele fica mascarado, atrás de botão "mostrar").

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

export function checkCronSecret(req: Request): boolean {
  const secret = process.env.CRON_SECRET || "";
  if (!secret) return false;

  const auth = req.headers.get("authorization") || "";
  if (auth.startsWith("Bearer ") && safeEqual(auth.slice(7).trim(), secret)) {
    return true;
  }

  const fromQuery = new URL(req.url).searchParams.get("secret") || "";
  if (fromQuery && safeEqual(fromQuery, secret)) {
    return true;
  }

  return false;
}
