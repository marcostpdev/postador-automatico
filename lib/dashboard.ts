// Cálculos dos cartões da Dashboard (iguais aos do SocialSuite), a partir dos
// dados reais: fila de posts, páginas conectadas e métricas da Central de
// Respostas. Funções puras para poder testar sem banco.

export type DashPost = { status?: string | null };
export type DashPage = { active?: boolean | null };
export type DashRule = {
  dmsSentCount?: number | null;
  publicRepliesCount?: number | null;
};

export type TaxaSelo = { label: "Ótimo" | "Bom" | "Atenção"; tone: "otimo" | "bom" | "atencao" };

export interface DashboardStats {
  postsNaFila: number;
  publicados: number;
  falhas: number;
  /** Taxa de sucesso formatada em pt-BR ("100,0%"); "—" quando nada foi processado. */
  taxaTexto: string;
  /** Percentual numérico (0–100) ou null quando nada foi processado. */
  taxaPct: number | null;
  taxaSelo: TaxaSelo | null;
  paginasConectadas: number;
  falhasApoio: string;
  dmsAutomaticas: number;
  respostasAutomaticas: number;
}

function num(v: number | null | undefined): number {
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0;
}

/** Selo da taxa de sucesso: ≥95% Ótimo, ≥80% Bom, abaixo disso Atenção. */
export function taxaSeloPara(pct: number): TaxaSelo {
  if (pct >= 95) return { label: "Ótimo", tone: "otimo" };
  if (pct >= 80) return { label: "Bom", tone: "bom" };
  return { label: "Atenção", tone: "atencao" };
}

/** Formata o percentual no padrão da foto: uma casa decimal com vírgula. */
export function formataTaxa(pct: number): string {
  return pct.toFixed(1).replace(".", ",") + "%";
}

export function computeDashboardStats(input: {
  posts: DashPost[];
  pages: DashPage[];
  rules: DashRule[];
}): DashboardStats {
  const posts = input.posts || [];
  const pages = input.pages || [];
  const rules = input.rules || [];

  const postsNaFila = posts.filter((p) => p.status === "agendado").length;
  const publicados = posts.filter((p) => p.status === "publicado").length;
  const falhas = posts.filter((p) => p.status === "falha").length;

  const processados = publicados + falhas;
  const taxaPct = processados > 0 ? (publicados / processados) * 100 : null;

  return {
    postsNaFila,
    publicados,
    falhas,
    taxaTexto: taxaPct === null ? "—" : formataTaxa(taxaPct),
    taxaPct,
    taxaSelo: taxaPct === null ? null : taxaSeloPara(taxaPct),
    paginasConectadas: pages.filter((p) => p.active !== false).length,
    falhasApoio: falhas === 0 ? "Tudo operando bem" : "Precisam de atenção",
    dmsAutomaticas: rules.reduce((s, r) => s + num(r.dmsSentCount), 0),
    respostasAutomaticas: rules.reduce((s, r) => s + num(r.publicRepliesCount), 0),
  };
}
