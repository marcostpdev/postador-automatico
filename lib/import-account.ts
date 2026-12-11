import { eq } from "drizzle-orm";
import { getDb, schema } from "./db";
import { getMetaCredentials } from "./settings";
import { MetaClient } from "./meta";
import { ensurePostCommentColumns } from "./ensure-schema";

// Importação de conta + Páginas a partir de um token de usuário, usada por
// DOIS caminhos: a importação manual colando o token (Contas Conectadas) e
// o login OAuth ("Adicionar conta com Facebook"). Sem limite de perfis
// (padrão Diamante): cada perfil vira uma conta própria.
//
// Regras de identidade (vários perfis sem bagunça):
// - A conta é identificada pelo ID do perfil do Facebook (fb_user_id):
//   conectar o MESMO perfil de novo ATUALIZA a conta existente (nome, foto
//   e tokens) em vez de criar uma conta duplicada.
// - A Página é única pelo ID da Página: se dois perfis trouxerem a mesma
//   Página, fica UM registro só, com o token mais recente — sem duplicar
//   no Agendar Post e sem apagar as Páginas/tokens dos outros perfis.
// - Publicar usa sempre o token salvo da Página, não importa qual perfil
//   a trouxe.
export interface ImportAccountResult {
  accountId: number;
  imported: number;
  warnings: string[];
  fbUserId: string | null;
  fbName: string | null;
  updatedAccount: boolean;
}

export async function importAccountWithToken(opts: {
  userToken: string;
  accountName?: string;
  meta?: MetaClient;
}): Promise<ImportAccountResult> {
  const meta = opts.meta || new MetaClient();
  const warnings: string[] = [];
  let tokenToUse = opts.userToken;
  let tokenExpiresAt: Date | null = null;
  let tokenNeverExpires = false;
  await ensurePostCommentColumns();

  // Tenta trocar por token de longa duração (~60 dias); se a troca falhar,
  // usa o token recebido mesmo assim e avisa (lição da correção do Space:
  // token de usuário do sistema recusa a troca, e isso não pode travar a
  // importação).
  const { appId, appSecret } = await getMetaCredentials();
  if (appId && appSecret) {
    try {
      const exchanged = await meta.exchangeLongLivedTokenWithExpiry(appId, appSecret, opts.userToken);
      tokenToUse = exchanged.token;
      tokenExpiresAt = exchanged.expiresAt;
    } catch (e: any) {
      warnings.push(
        `Não foi possível trocar pelo token de longa duração (${e.message}). Importei com o token recebido — ele pode expirar em poucas horas.`
      );
    }
  } else {
    warnings.push("App ID/Secret não salvos: importei com o token recebido, sem troca por longa duração.");
  }

  // Sem expires_in na troca (ou troca recusada): pergunta a expiração do
  // token que vai ficar guardado, pra alimentar o aviso dos ~60 dias.
  if (!tokenExpiresAt && appId && appSecret) {
    try {
      const dbg = await meta.debugTokenExpiry(appId, appSecret, tokenToUse);
      tokenExpiresAt = dbg.expiresAt;
      tokenNeverExpires = dbg.neverExpires;
    } catch { /* sem data: o backfill preguiçoso tenta depois */ }
  }

  const me = await meta.me(tokenToUse).catch(() => null);
  const fbUserId: string | null = me?.id || null;
  const fbName: string | null = me?.name || null;
  const pictureUrl: string | null = me?.picture?.data?.url || null;

  const importedPages = await meta.importPages(tokenToUse);
  if (!importedPages.length) {
    throw new Error(
      "Nenhuma Página encontrada para esta conta. Confira se o perfil administra alguma Página e se a permissão pages_show_list foi aceita."
    );
  }

  const db = getDb();
  const name = (opts.accountName || "").trim() || fbName || "Minha conta";

  // Conta pelo ID do perfil: reconectar o mesmo perfil atualiza a conta.
  let accountId: number;
  let updatedAccount = false;
  const allAccounts = await db.select().from(schema.accounts);
  const existing = fbUserId ? allAccounts.find((a) => a.fbUserId === fbUserId) : undefined;
  if (existing) {
    accountId = existing.id;
    updatedAccount = true;
    await db
      .update(schema.accounts)
      .set({
        name,
        userToken: opts.userToken,
        longToken: tokenToUse,
        tokenExpiresAt,
        tokenNeverExpires,
        ...(pictureUrl ? { fbPictureUrl: pictureUrl } : {}),
      })
      .where(eq(schema.accounts.id, accountId));
  } else {
    const [account] = await db
      .insert(schema.accounts)
      .values({
        name,
        fbUserId,
        fbPictureUrl: pictureUrl,
        userToken: opts.userToken,
        longToken: tokenToUse,
        tokenExpiresAt,
        tokenNeverExpires,
      })
      .returning();
    accountId = account.id;
  }

  // Páginas: upsert pelo ID da Página (registro único, token mais recente).
  let count = 0;
  for (const p of importedPages) {
    await db
      .insert(schema.pages)
      .values({
        fbPageId: p.id,
        name: p.name,
        category: p.category || null,
        pageToken: p.access_token,
        accountId,
        active: true,
      })
      .onConflictDoUpdate({
        target: schema.pages.fbPageId,
        set: {
          name: p.name,
          category: p.category || null,
          pageToken: p.access_token,
          accountId,
          active: true,
        },
      });
    count++;
  }

  return { accountId, imported: count, warnings, fbUserId, fbName, updatedAccount };
}
