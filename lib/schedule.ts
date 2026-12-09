// Lógica pura de agendamento (testável sem banco nem rede).
export function nextRepeat(from: Date, everyDays: number): Date {
  const d = new Date(from);
  d.setDate(d.getDate() + everyDays);
  return d;
}

// Próxima ocorrência de uma repetição, ou null se passou do limite.
export function planNextRepeat(opts: {
  scheduledAt: Date;
  everyDays?: number | null;
  until?: Date | null;
}): Date | null {
  if (!opts.everyDays || opts.everyDays <= 0) return null;
  const next = nextRepeat(opts.scheduledAt, opts.everyDays);
  if (opts.until && next > opts.until) return null;
  return next;
}

export function isDue(scheduledAt: Date, now: Date): boolean {
  return scheduledAt.getTime() <= now.getTime();
}

// Grade de horários: dado um índice, devolve o próximo horário da grade.
export function nextSlot(grid: string[], from: Date): Date {
  const times = grid
    .map((g) => g.trim())
    .filter((g) => /^\d{1,2}:\d{2}$/.test(g))
    .sort();
  if (!times.length) return from;
  for (let add = 0; add < 8; add++) {
    for (const t of times) {
      const [h, m] = t.split(":").map(Number);
      const d = new Date(from);
      d.setDate(d.getDate() + add);
      d.setHours(h, m, 0, 0);
      if (d > from) return d;
    }
  }
  return from;
}

// Grade por página: slots por dia da semana (0=domingo..6=sábado), valores
// "HH:MM". Devolve o próximo instante > from que case com algum slot,
// procurando até 8 dias à frente; sem slot válido, devolve `from`.
export function nextGridSlot(
  slots: Record<string, string[]> | Record<number, string[]>,
  from: Date
): Date {
  const byDay = new Map<number, string[]>();
  for (const [k, v] of Object.entries(slots || {})) {
    const day = Number(k);
    if (!Number.isInteger(day) || day < 0 || day > 6 || !Array.isArray(v)) continue;
    const times = v
      .map((t) => String(t).trim())
      .filter((t) => /^\d{1,2}:\d{2}$/.test(t))
      .sort();
    if (times.length) byDay.set(day, times);
  }
  if (!byDay.size) return from;
  for (let add = 0; add < 8; add++) {
    const base = new Date(from);
    base.setDate(base.getDate() + add);
    const times = byDay.get(base.getDay());
    if (!times) continue;
    for (const t of times) {
      const [h, m] = t.split(":").map(Number);
      const d = new Date(base);
      d.setHours(h, m, 0, 0);
      if (d > from) return d;
    }
  }
  return from;
}
