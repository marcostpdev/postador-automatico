import { eq } from "drizzle-orm";
import { getDb, schema } from "./db";
import { ensurePostCommentColumns } from "./ensure-schema";
import { getMetaCredentials } from "./settings";
import { MetaClient } from "./meta";
import { tokenExpiryInfo, type TokenExpiryStatus } from "./token-expiry";

// Expiração do acesso de cada conta conectada, para o aviso no painel.
// Contas conectadas antes desta função não têm data guardada: preenchemos
// de forma preguiçosa consultando o debug_token da Meta (app token), uma
// única vez por conta — depois a data fica no banco. Token/secret nunca
// saem daqui: só nome do perfil, data e dias restantes.

export interface AccountExpiry {
  accountId: number;
  name: string;
  tokenExpiresAt: string | null;
  neverExpires: boolean;
  status: TokenExpiryStatus;
  daysLeft: number | null;
}

export async function listAccountExpiries(meta: MetaClient = new MetaClient()): Promise<AccountExpiry[]> {
  await ensurePostCommentColumns();
  const db = getDb();
  const rows = await db.select().from(schema.accounts);

  const missing = rows.filter((a) => !a.tokenExpiresAt && !a.tokenNeverExpires && a.longToken);
  if (missing.length) {
    const { appId, appSecret } = await getMetaCredentials().catch(() => ({ appId: "", appSecret: "" }));
    if (appId && appSecret) {
      for (const a of missing) {
        try {
          const { expiresAt, neverExpires } = await meta.debugTokenExpiry(appId, appSecret, a.longToken as string);
          if (expiresAt || neverExpires) {
            await db.update(schema.accounts)
              .set({ tokenExpiresAt: expiresAt, tokenNeverExpires: neverExpires })
              .where(eq(schema.accounts.id, a.id));
            a.tokenExpiresAt = expiresAt;
            a.tokenNeverExpires = neverExpires;
          }
        } catch {
          // Meta fora do ar/token recusado: tenta de novo na próxima
          // abertura, sem quebrar o painel nem expor o erro cru.
        }
      }
    }
  }

  const now = new Date();
  return rows.map((a) => {
    const info = tokenExpiryInfo(a.tokenExpiresAt, a.tokenNeverExpires, now);
    return {
      accountId: a.id,
      name: a.name,
      tokenExpiresAt: a.tokenExpiresAt ? new Date(a.tokenExpiresAt).toISOString() : null,
      neverExpires: !!a.tokenNeverExpires,
      status: info.status,
      daysLeft: info.daysLeft,
    };
  });
}
