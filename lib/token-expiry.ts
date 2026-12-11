// Aviso de expiração do acesso de cada perfil conectado.
// O token de longa duração da Meta dura ~60 dias; avisamos quando
// faltarem 7 dias ou menos, e em vermelho quando já expirou.
// expires_at = 0 na Meta (ex.: usuário do sistema) = não expira.

export const TOKEN_WARNING_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

export type TokenExpiryStatus = "sem-data" | "nao-expira" | "ok" | "aviso" | "expirado";

export interface TokenExpiryInfo {
  status: TokenExpiryStatus;
  /** Dias inteiros restantes (negativo = já expirou); null sem data. */
  daysLeft: number | null;
}

export function tokenExpiryInfo(
  expiresAt: Date | string | number | null | undefined,
  neverExpires: boolean | null | undefined,
  now: Date = new Date()
): TokenExpiryInfo {
  if (neverExpires) return { status: "nao-expira", daysLeft: null };
  if (expiresAt === null || expiresAt === undefined || expiresAt === 0 || expiresAt === "") {
    return { status: "sem-data", daysLeft: null };
  }
  const exp = expiresAt instanceof Date ? expiresAt.getTime() : new Date(expiresAt).getTime();
  if (!Number.isFinite(exp) || exp <= 0) return { status: "sem-data", daysLeft: null };
  const daysLeft = Math.ceil((exp - now.getTime()) / DAY_MS);
  if (exp <= now.getTime()) return { status: "expirado", daysLeft };
  if (daysLeft <= TOKEN_WARNING_DAYS) return { status: "aviso", daysLeft };
  return { status: "ok", daysLeft };
}

/** Texto curto do aviso, ex.: "expira em 3 dias", "expira hoje", "já expirou". */
export function tokenExpiryText(info: TokenExpiryInfo): string | null {
  if (info.status === "expirado") return "já expirou";
  if (info.status === "aviso" || info.status === "ok") {
    if (info.daysLeft === 0) return "expira hoje";
    if (info.daysLeft === 1) return "expira amanhã";
    return `expira em ${info.daysLeft} dias`;
  }
  if (info.status === "nao-expira") return "não expira";
  return null;
}
