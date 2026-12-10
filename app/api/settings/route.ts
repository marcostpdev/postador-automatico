import { requireAuth } from "@/lib/auth";
import { getSetting, setSetting, getMetaCredentials, getMetaLoginConfigId } from "@/lib/settings";
import { getPublicationsPaused, setPublicationsPaused, countOverduePosts } from "@/lib/publications";
import { MetaClient } from "@/lib/meta";

export async function GET(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const { appId, appSecret } = await getMetaCredentials();

  // Robô automático (agendador externo): URL pública do /api/cron montada a
  // partir do endereço do próprio app. O CRON_SECRET só é devolvido aqui,
  // na área de configurações protegida pela senha do painel, para montar o
  // campo mascarado com botão "mostrar" — ele nunca aparece em texto aberto
  // em nenhuma página pública nem em respostas de outras rotas.
  const host = req.headers.get("host") || "";
  const proto = req.headers.get("x-forwarded-proto") || (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  const cronUrl = host ? `${proto}://${host}/api/cron` : "/api/cron";
  const cronSecret = process.env.CRON_SECRET || "";
  let lastRobotRun: any = null;
  try {
    const raw = await getSetting("robot_last_run");
    if (raw) lastRobotRun = JSON.parse(raw);
  } catch { /* sem registro ainda */ }

  return Response.json({
    ok: true,
    appId,
    hasSecret: !!appSecret,
    loginConfigId: await getMetaLoginConfigId(),
    bioTitle: await getSetting("bio_title"),
    bioDescription: await getSetting("bio_description"),
    scheduleGrid: await getSetting("schedule_grid"),
    cronUrl,
    cronSecret,
    cronSecretSet: !!cronSecret,
    lastRobotRun,
    publicationsPaused: await getPublicationsPaused(),
    overdueCount: await countOverduePosts(),
    profilePhotoUrl: await getSetting("profile_photo_url"),
  });
}

// Salva App ID/Secret validando na Meta antes (lição da correção do Space:
// nunca salvar credencial recusada sem avisar).
export async function POST(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const body = await req.json().catch(() => ({}));
  const appId = String(body.appId || "").trim();
  const appSecret = String(body.appSecret || "").trim();
  if (body.bioTitle !== undefined) await setSetting("bio_title", String(body.bioTitle));
  if (body.bioDescription !== undefined) await setSetting("bio_description", String(body.bioDescription));
  if (body.scheduleGrid !== undefined) await setSetting("schedule_grid", String(body.scheduleGrid));
  // config_id do Login para Empresas: salva junto (aceita vazio = remover,
  // voltando ao fluxo clássico com scope). Não é segredo, não passa pela
  // validação de credenciais abaixo.
  if (body.loginConfigId !== undefined) await setSetting("meta_login_config_id", String(body.loginConfigId).trim());
  // Pausa global das publicações: liga/desliga sem tocar nas credenciais.
  if (body.publicationsPaused !== undefined) await setPublicationsPaused(!!body.publicationsPaused);
  // Foto de perfil do menu lateral: salva a URL enviada (string vazia = remover).
  if (body.profilePhotoUrl !== undefined) await setSetting("profile_photo_url", String(body.profilePhotoUrl).trim());
  if (appId || appSecret) {
    const current = await getMetaCredentials();
    const idFinal = appId || current.appId;
    const secretFinal = appSecret || current.appSecret;
    if (!idFinal || !secretFinal) {
      return Response.json({ ok: false, error: "Preencha o App ID e a Chave secreta do app da Meta." }, { status: 400 });
    }
    try {
      const meta = new MetaClient();
      const app = await meta.validateApp(idFinal, secretFinal);
      await setSetting("meta_app_id", idFinal);
      await setSetting("meta_app_secret", secretFinal);
      return Response.json({ ok: true, message: `Credenciais validadas na Meta (app: ${app.appName || app.appId}).` });
    } catch (e: any) {
      return Response.json({ ok: false, error: e?.message || "A Meta recusou as credenciais." }, { status: 400 });
    }
  }
  return Response.json({ ok: true, message: "Configurações salvas." });
}
