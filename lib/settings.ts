import { eq } from "drizzle-orm";
import { getDb, schema } from "./db";

export async function getSetting(key: string): Promise<string> {
  const db = getDb();
  const rows = await db.select().from(schema.settings).where(eq(schema.settings.key, key)).limit(1);
  return rows[0]?.value || "";
}

export async function setSetting(key: string, value: string) {
  const db = getDb();
  await db
    .insert(schema.settings)
    .values({ key, value })
    .onConflictDoUpdate({ target: schema.settings.key, set: { value } });
}

// Credenciais da Meta: painel (banco) tem prioridade; ambiente é a reserva.
export async function getMetaCredentials() {
  const appId = (await getSetting("meta_app_id")) || process.env.META_APP_ID || "";
  const appSecret = (await getSetting("meta_app_secret")) || process.env.META_APP_SECRET || "";
  return { appId, appSecret };
}

// ID da "configuração" do Login do Facebook para Empresas (config_id).
// Apps desse tipo NÃO aceitam o parâmetro scope no diálogo de login: as
// permissões ficam definidas na configuração criada no painel do app, e o
// diálogo recebe só o config_id. Sem config_id salvo, o login usa o fluxo
// clássico com scope (apps com Login do Facebook comum).
export async function getMetaLoginConfigId() {
  return (await getSetting("meta_login_config_id")) || process.env.META_LOGIN_CONFIG_ID || "";
}
