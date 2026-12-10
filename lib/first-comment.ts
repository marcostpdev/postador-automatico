// Regras puras do 1º comentário (modos da tela Agendar Post):
// - "mesmo": o mesmo texto em todas as páginas;
// - "variar": uma lista de variações, distribuídas em rodízio na ordem de
//   seleção das páginas (página 1 → variação 1, página 2 → variação 2,
//   página 3 → variação 1 de novo...);
// - "por-pagina": um texto próprio para cada página selecionada.
// O texto resolvido de cada página é gravado no post dela (first_comment),
// então a publicação e as novas tentativas usam exatamente esse texto.
export type FirstCommentMode = "mesmo" | "variar" | "por-pagina";

export function resolveFirstComment(input: {
  mode?: string | null;
  base?: string | null;
  variants?: string[] | null;
  byPage?: Record<string, string> | null;
  pageId: number;
  pageIndex: number;
}): string | null {
  const clean = (v: unknown) => {
    const s = typeof v === "string" ? v.trim() : "";
    return s ? s : null;
  };
  if (input.mode === "por-pagina") {
    return clean(input.byPage?.[String(input.pageId)]) ?? clean(input.base);
  }
  if (input.mode === "variar") {
    const variants = (input.variants || []).map(clean).filter(Boolean) as string[];
    if (variants.length) return variants[Math.abs(input.pageIndex) % variants.length];
    return clean(input.base);
  }
  return clean(input.base);
}

// Atraso do 1º comentário em minutos, saneado: 0 = junto com o post.
// Teto de 7 dias para o robô não guardar comentário esquecido para sempre.
export function sanitizeCommentDelayMinutes(raw: unknown): number {
  const n = Math.floor(Number(raw) || 0);
  if (!isFinite(n) || n <= 0) return 0;
  return Math.min(n, 7 * 24 * 60);
}

// "Deletar às" do 1º comentário: minutos depois que o comentário sair.
// null = não deletar. Teto de 30 dias.
export function sanitizeCommentDeleteAfterMinutes(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === "") return null;
  const n = Math.floor(Number(raw) || 0);
  if (!isFinite(n) || n <= 0) return null;
  return Math.min(n, 30 * 24 * 60);
}

// Horário em que o 1º comentário deve sair, a partir da publicação do post.
export function firstCommentDueAt(publishedAt: Date, delayMinutes: number | null | undefined): Date {
  return new Date(publishedAt.getTime() + sanitizeCommentDelayMinutes(delayMinutes) * 60000);
}

// Horário de deletar o 1º comentário, a partir de quando ele saiu.
export function firstCommentDeleteAt(commentedAt: Date, deleteAfterMinutes: number | null | undefined): Date | null {
  const m = sanitizeCommentDeleteAfterMinutes(deleteAfterMinutes);
  return m === null ? null : new Date(commentedAt.getTime() + m * 60000);
}

// O comentário pendente já pode sair (atraso vencido) e ainda está dentro
// da janela de novas tentativas (24h depois do horário em que devia sair)?
export function firstCommentRetryDue(
  post: { publishedAt: Date | null; firstCommentAt: Date | null },
  now: Date
): boolean {
  if (!post.publishedAt) return false;
  const due = post.firstCommentAt ?? post.publishedAt;
  if (due.getTime() > now.getTime()) return false;
  return now.getTime() - due.getTime() <= 24 * 60 * 60 * 1000;
}
