// Padrões persistentes da tela Agendar Post (sobrevivem a atualizar a
// página e reabrir o painel — guardados no navegador, em localStorage):
// - a última data/horário escolhidos ficam fixos;
// - o intervalo entre páginas já vem em 1 minuto (e guarda a troca);
// - as páginas já vêm selecionadas na ordem abaixo (e guardam a troca).
// O padrão de páginas só vale enquanto não houver preferência salva:
// depois que eu mudo a seleção, a minha escolha é que fica.
export const AGENDAR_PREFS_KEY = "agendar_prefs_v1";

export const DEFAULT_PAGE_INTERVAL_SECONDS = 60;

export const DEFAULT_PAGE_NAMES = [
  "Direita x Esquerda - Debate Político",
  "Alerta Notícias",
  "Apoio a Flávio Bolsonaro Presidente 2026",
  "TV Bolsonaro Brasil",
  "Brasil em Debate",
];

export type AgendarPrefs = {
  when?: string;
  pageIntervalSeconds?: number;
  // Nomes (não ids) para a preferência sobreviver a reimportar as páginas.
  // null/ausente = ainda não há preferência salva (vale o padrão);
  // [] = eu limpei a seleção de propósito (respeitar o vazio).
  selectedPageNames?: string[] | null;
};

export function parseAgendarPrefs(raw: string | null | undefined): AgendarPrefs {
  if (!raw) return {};
  try {
    const v = JSON.parse(raw);
    if (!v || typeof v !== "object") return {};
    const out: AgendarPrefs = {};
    if (typeof v.when === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v.when)) out.when = v.when;
    if (typeof v.pageIntervalSeconds === "number" && isFinite(v.pageIntervalSeconds) && v.pageIntervalSeconds >= 0) {
      out.pageIntervalSeconds = Math.floor(v.pageIntervalSeconds);
    }
    if (Array.isArray(v.selectedPageNames)) {
      out.selectedPageNames = v.selectedPageNames.filter((n: unknown) => typeof n === "string");
    }
    return out;
  } catch {
    return {};
  }
}

export function serializeAgendarPrefs(prefs: AgendarPrefs): string {
  return JSON.stringify(prefs);
}

// Seleção inicial de páginas: a preferência salva (na ordem salva) ou,
// sem preferência, as páginas padrão na ordem exata combinada. Casa por
// nome, ignorando maiúsculas/espaços das pontas; página que não existe
// mais simplesmente não entra.
export function resolveInitialSelection(
  pages: { id: number; name: string }[],
  prefs: AgendarPrefs
): number[] {
  const names = prefs.selectedPageNames ?? DEFAULT_PAGE_NAMES;
  const byName = new Map(pages.map((p) => [p.name.trim().toLowerCase(), p.id]));
  const out: number[] = [];
  for (const name of names) {
    const id = byName.get(name.trim().toLowerCase());
    if (id !== undefined && !out.includes(id)) out.push(id);
  }
  return out;
}

export function namesForSelection(
  pages: { id: number; name: string }[],
  selectedIds: number[]
): string[] {
  const byId = new Map(pages.map((p) => [p.id, p.name]));
  return selectedIds.map((id) => byId.get(id)).filter(Boolean) as string[];
}
