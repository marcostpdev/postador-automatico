import { and, eq, gte, lt } from "drizzle-orm";
import { getDb } from "./db";
import { loginAttempts } from "./schema";

// Blindagem da tela de login contra adivinhação de senha (força bruta).
//
// Desenho aprovado pelo usuário:
// - O bloqueio é POR IP e vale SÓ para NOVOS logins: quem já está logado
//   (cookie de sessão válido) continua usando o painel normalmente, e o
//   robô (/api/cron) nem passa por aqui — ele tem o segredo próprio dele.
// - Regra: 5 falhas do mesmo IP dentro de 15 minutos → aquele IP fica
//   bloqueado por 15 minutos (contados da falha mais recente do grupo).
//   Durante o bloqueio a rota responde a mensagem amigável SEM comparar a
//   senha — nem a senha certa entra daquele IP até o bloqueio passar.
// - Login com sucesso zera as falhas daquele IP.
// - Registros velhos são apagados de forma preguiçosa na própria rota de
//   login (nenhum cron novo).
// - Se o banco estiver fora do ar ou a tabela ainda não existir (setup não
//   rodado), a proteção degrada em silêncio e o login segue o fluxo normal
//   (a senha continua sendo exigida) — a blindagem nunca tranca o painel.

export const LOGIN_MAX_FAILURES = 5;
export const LOGIN_WINDOW_MS = 15 * 60 * 1000; // janela das 5 falhas
export const LOGIN_BLOCK_MS = 15 * 60 * 1000; // duração do bloqueio
const PURGE_AGE_MS = 24 * 60 * 60 * 1000; // registros mais velhos que isso são lixo

export const LOGIN_BLOCKED_MESSAGE =
  "Muitas tentativas erradas. Tente de novo em alguns minutos.";

// IP de quem chamou: na Vercel, o primeiro IP do x-forwarded-for é o do
// visitante (os demais são proxies). Fallback: x-real-ip e, por último, um
// rótulo fixo (em dev local, sem proxy, todo mundo cai no mesmo balde).
export function getClientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  const real = req.headers.get("x-real-ip")?.trim();
  if (real) return real;
  return "desconhecido";
}

// Armazenamento das falhas — interface pequena para a lógica ser testável
// com um mapa em memória, sem banco real.
export interface LoginAttemptStore {
  recentFailures(ip: string, since: Date): Promise<Date[]>;
  addFailure(ip: string, at: Date): Promise<void>;
  clearFailures(ip: string): Promise<void>;
  purgeOlderThan(cutoff: Date): Promise<void>;
}

export interface LoginBlock {
  blocked: boolean;
  retryAfterSeconds: number;
}

const NOT_BLOCKED: LoginBlock = { blocked: false, retryAfterSeconds: 0 };

// Decide se o IP está bloqueado agora. Olha as 5 falhas mais recentes: se
// elas couberem na janela de 15 min, o bloqueio vai até 15 min depois da
// mais recente delas.
export async function checkLoginBlock(
  store: LoginAttemptStore,
  ip: string,
  now: Date = new Date()
): Promise<LoginBlock> {
  // Buscar um pouco além do necessário: a 5ª falha pode estar até
  // (janela + bloqueio) no passado e ainda sustentar um bloqueio ativo.
  const since = new Date(now.getTime() - (LOGIN_WINDOW_MS + LOGIN_BLOCK_MS));
  const times = (await store.recentFailures(ip, since))
    .map((t) => new Date(t).getTime())
    .filter((t) => t <= now.getTime())
    .sort((a, b) => b - a); // mais recente primeiro
  if (times.length < LOGIN_MAX_FAILURES) return NOT_BLOCKED;
  const newest = times[0];
  const fifth = times[LOGIN_MAX_FAILURES - 1];
  if (newest - fifth > LOGIN_WINDOW_MS) return NOT_BLOCKED;
  const unblockAt = newest + LOGIN_BLOCK_MS;
  if (now.getTime() >= unblockAt) return NOT_BLOCKED;
  return {
    blocked: true,
    retryAfterSeconds: Math.ceil((unblockAt - now.getTime()) / 1000),
  };
}

// Registra uma falha e aproveita para limpar registros velhos (limpeza
// preguiçosa, sem cron novo). Falha da limpeza não quebra o login.
export async function recordLoginFailure(
  store: LoginAttemptStore,
  ip: string,
  now: Date = new Date()
): Promise<void> {
  await store.addFailure(ip, now);
  await store
    .purgeOlderThan(new Date(now.getTime() - PURGE_AGE_MS))
    .catch(() => {});
}

// Login com sucesso: zera o contador daquele IP.
export async function registerLoginSuccess(
  store: LoginAttemptStore,
  ip: string
): Promise<void> {
  await store.clearFailures(ip);
}

type Db = ReturnType<typeof getDb>;

export function drizzleLoginAttemptStore(db: Db): LoginAttemptStore {
  return {
    async recentFailures(ip, since) {
      const rows = await db
        .select({ createdAt: loginAttempts.createdAt })
        .from(loginAttempts)
        .where(and(eq(loginAttempts.ip, ip), gte(loginAttempts.createdAt, since)));
      return rows.map((r) => new Date(r.createdAt));
    },
    async addFailure(ip, at) {
      await db.insert(loginAttempts).values({ ip, createdAt: at });
    },
    async clearFailures(ip) {
      await db.delete(loginAttempts).where(eq(loginAttempts.ip, ip));
    },
    async purgeOlderThan(cutoff) {
      await db.delete(loginAttempts).where(lt(loginAttempts.createdAt, cutoff));
    },
  };
}

// Store real (banco). Sem DATABASE_URL (dev/teste), devolve null e a rota
// segue sem a blindagem — mesmo comportamento de antes desta proteção.
export function getLoginAttemptStore(): LoginAttemptStore | null {
  try {
    return drizzleLoginAttemptStore(getDb());
  } catch {
    return null;
  }
}
