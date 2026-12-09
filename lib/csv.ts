// Parser puro do CSV de importação de posts (aba "Via CSV").
// Formato: cabeçalho `legenda,link,midia,data_hora` — separador vírgula
// ou ponto-e-vírgula (detectado pelo cabeçalho). data_hora aceita
// "AAAA-MM-DD HH:MM" ou ISO. midia = uma URL por linha.

export type CsvPostItem = {
  message: string;
  link?: string;
  mediaUrls: string[];
  scheduledAt?: string; // ISO
};

export type CsvParseResult = { items: CsvPostItem[]; errors: string[] };

// Divide uma linha CSV respeitando aspas duplas ("" = aspa escapada).
function splitCsvLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') { cur += '"'; i++; }
        else inQuotes = false;
      } else cur += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === sep) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

// "2026-01-31 19:00" (local) ou ISO → ISO string; null se inválida.
export function parseCsvDate(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (m) {
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6] || 0));
    return isNaN(d.getTime()) ? null : d.toISOString();
  }
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d.toISOString();
}

export function parseCsvPosts(text: string): CsvParseResult {
  const errors: string[] = [];
  const items: CsvPostItem[] = [];
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (!lines.length) return { items, errors: ["O arquivo está vazio."] };

  const headerLine = lines[0];
  const sep = headerLine.includes(";") ? ";" : ",";
  const header = splitCsvLine(headerLine, sep).map((h) => h.toLowerCase());
  const idx = {
    legenda: header.indexOf("legenda"),
    link: header.indexOf("link"),
    midia: header.indexOf("midia"),
    data_hora: header.indexOf("data_hora"),
  };
  if (idx.legenda < 0 && idx.midia < 0 && idx.link < 0) {
    return { items, errors: ["Cabeçalho inválido. Use: legenda,link,midia,data_hora"] };
  }

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i], sep);
    const get = (j: number) => (j >= 0 ? (cols[j] || "").trim() : "");
    const message = get(idx.legenda);
    const link = get(idx.link);
    const midia = get(idx.midia);
    const dataHora = get(idx.data_hora);
    const lineNo = i + 1;
    if (!message && !link && !midia) {
      errors.push(`Linha ${lineNo}: linha sem legenda, link ou mídia — ignorada.`);
      continue;
    }
    let scheduledAt: string | undefined;
    if (dataHora) {
      const parsed = parseCsvDate(dataHora);
      if (!parsed) {
        errors.push(`Linha ${lineNo}: data_hora inválida ("${dataHora}"). Use AAAA-MM-DD HH:MM ou ISO.`);
        continue;
      }
      scheduledAt = parsed;
    }
    items.push({
      message,
      link: link || undefined,
      mediaUrls: midia ? [midia] : [],
      scheduledAt,
    });
  }
  return { items, errors };
}
