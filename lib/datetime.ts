// Horários do painel são sempre horário de Brasília. Um valor sem fuso
// (ex.: "2026-12-11T17:15", como sai de um campo datetime-local) tem que
// ser lido como 17:15 em America/Sao_Paulo — nunca como UTC. Sem isso, o
// servidor (que roda em UTC) gravava 17:15Z e a fila mostrava 14:15.
import { zonedTimeToUtc } from "./schedule";

export const PANEL_TIME_ZONE = "America/Sao_Paulo";

// Fusos oferecidos no painel. O padrão é sempre Brasília; a escolha do
// usuário fica lembrada no navegador, mas nunca vira o padrão inicial.
export const TIMEZONE_OPTIONS: { value: string; label: string }[] = [
  { value: "America/Sao_Paulo", label: "Brasília (padrão)" },
  { value: "America/Noronha", label: "Fernando de Noronha" },
  { value: "America/Manaus", label: "Manaus/Amazonas" },
  { value: "America/Cuiaba", label: "Cuiabá/Mato Grosso" },
  { value: "America/Porto_Velho", label: "Porto Velho/Rondônia" },
  { value: "America/Boa_Vista", label: "Boa Vista/Roraima" },
  { value: "America/Rio_Branco", label: "Rio Branco/Acre" },
  { value: "America/New_York", label: "EUA — Nova York" },
  { value: "America/Los_Angeles", label: "EUA — Los Angeles" },
  { value: "Europe/Lisbon", label: "Portugal — Lisboa" },
  { value: "Europe/Madrid", label: "Espanha — Madri" },
  { value: "Europe/London", label: "Reino Unido — Londres" },
  { value: "Europe/Paris", label: "França — Paris" },
  { value: "Europe/Berlin", label: "Alemanha — Berlim" },
  { value: "Europe/Rome", label: "Itália — Roma" },
  { value: "America/Argentina/Buenos_Aires", label: "Argentina — Buenos Aires" },
  { value: "America/Mexico_City", label: "México — Cidade do México" },
  { value: "Asia/Tokyo", label: "Japão — Tóquio" },
  { value: "Asia/Shanghai", label: "China — Pequim" },
  { value: "Australia/Sydney", label: "Austrália — Sydney" },
];

export function isPanelTimeZone(tz: unknown): tz is string {
  return typeof tz === "string" && TIMEZONE_OPTIONS.some((o) => o.value === tz);
}
export function panelTimeZoneLabel(tz: string): string {
  return TIMEZONE_OPTIONS.find((o) => o.value === tz)?.label || "Brasília (padrão)";
}
export const PAST_SCHEDULE_ERROR = "Esse horário já passou. Escolha um horário a partir de agora.";

const NAIVE_RE = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/;

// Converte o que chega do painel/API num instante absoluto. Com fuso
// (ISO com Z ou ±HH:MM) vale o fuso informado; sem fuso, é Brasília.
export function parsePanelDateTime(raw: unknown, timeZone: string = PANEL_TIME_ZONE): Date | null {
  if (raw instanceof Date) return isNaN(raw.getTime()) ? null : raw;
  if (typeof raw !== "string" || !raw.trim()) return null;
  const s = raw.trim();
  const m = s.match(NAIVE_RE);
  if (m) {
    const d = zonedTimeToUtc(
      Number(m[1]), Number(m[2]), Number(m[3]),
      Number(m[4]), Number(m[5]), isPanelTimeZone(timeZone) ? timeZone : PANEL_TIME_ZONE, Number(m[6] || 0)
    );
    return isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

// Erro se o horário já passou (vencido); null se está no futuro.
export function pastScheduleError(date: Date | null, now: Date = new Date()): string | null {
  if (!date) return null;
  return date.getTime() <= now.getTime() ? PAST_SCHEDULE_ERROR : null;
}

// Valor para campo datetime-local / prompt, no horário de Brasília:
// um post das 17:15 abre para editar mostrando 17:15.
export function toPanelInputValue(raw: string | Date | null | undefined, timeZone: string = PANEL_TIME_ZONE): string {
  if (!raw) return "";
  const d = raw instanceof Date ? raw : new Date(raw);
  if (isNaN(d.getTime())) return "";
  const parts: Record<string, string> = {};
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: isPanelTimeZone(timeZone) ? timeZone : PANEL_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false,
  });
  for (const p of fmt.formatToParts(d)) {
    if (p.type !== "literal") parts[p.type] = p.value;
  }
  const hour = parts.hour === "24" ? "00" : parts.hour;
  return `${parts.year}-${parts.month}-${parts.day}T${hour}:${parts.minute}`;
}

// O que o usuário digitou (Brasília) → ISO absoluto para mandar à API.
export function panelInputToIso(value: string, timeZone: string = PANEL_TIME_ZONE): string | null {
  const d = parsePanelDateTime(value, timeZone);
  return d ? d.toISOString() : null;
}
