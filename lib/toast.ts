// Toast de confirmação rápido do Agendar Post: aparece no sucesso e
// some sozinho em ~1,5s, sem travar a tela nem o próximo agendamento.
// Agendar de novo em seguida substitui o toast anterior na hora.
export const TOAST_DURATION_MS = 1500;
export const TOAST_EVENT = "publix:toast";

export function scheduledToastText(created: number): string {
  return created === 1
    ? "✅ Post agendado com sucesso"
    : `✅ ${created} posts agendados com sucesso`;
}

/** Texto do toast do "Publicar Agora", honesto com o resultado real.
 *  Retorna null quando houve falha — aí o erro fica no alerta fixo,
 *  nunca escondido num toast que some. */
export function publishNowToastText(r: any): string | null {
  const p = r?.publishNow;
  if (!p) return "✅ Na fila para publicar agora";
  if (p.failed) return null;
  const parts: string[] = [];
  if (p.published) parts.push(p.published === 1 ? "✅ Post publicado" : `✅ ${p.published} posts publicados`);
  if (p.scheduledLater) parts.push(`${p.scheduledLater} agendado(s) pelo intervalo`);
  if (p.pending) parts.push(`${p.pending} na fila para o próximo ciclo`);
  return parts.length ? parts.join(" · ") : null;
}
