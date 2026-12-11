"use client";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api } from "@/components/api";
import PagePicker from "@/components/PagePicker";
import MediaUploader from "@/components/MediaUploader";
import BatchUploader, { type BatchItem } from "@/components/BatchUploader";
import EmojiButton, { insertAtCursor } from "@/components/EmojiButton";
import { parseCsvPosts, type CsvPostItem } from "@/lib/csv";
import { panelInputToIso, parsePanelDateTime, pastScheduleError } from "@/lib/datetime";
import TimezoneSelect, { usePanelTimeZone } from "@/components/TimezoneSelect";
import { showToast } from "@/components/Toast";
import { publishNowToastText, scheduledToastText } from "@/lib/toast";
import {
  AGENDAR_PREFS_KEY, DEFAULT_PAGE_INTERVAL_SECONDS, namesForSelection,
  parseAgendarPrefs, resolveInitialSelection, serializeAgendarPrefs,
  type AgendarPrefs,
} from "@/lib/agendar-prefs";
import {
  Clock3, Expand, Hash, Link2, PanelRightClose, Repeat2, Settings2, Timer, Trash2, Zap,
} from "lucide-react";

// Ícones coloridos (mesmos tamanhos de antes, só a cor muda).
function ChartColorIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <rect x="4" y="12" width="4" height="8" rx="1" fill="#22c55e" />
      <rect x="10" y="7" width="4" height="13" rx="1" fill="#ef4444" />
      <rect x="16" y="3" width="4" height="17" rx="1" fill="#3b82f6" />
      <path d="M3 21h18" stroke="#94a3b8" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
function ClipboardColorIcon({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <rect x="5" y="4" width="14" height="17" rx="2" fill="#f59e0b" />
      <rect x="7.5" y="6.5" width="9" height="12" rx="1" fill="#ffffff" />
      <rect x="9" y="2.5" width="6" height="4" rx="1.2" fill="#b45309" />
      <path d="M9.5 11h5M9.5 14h5" stroke="#38bdf8" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
function ClapperColorIcon({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <rect x="3" y="10" width="18" height="10" rx="2" fill="#7c3aed" />
      <path d="M3.5 9.5 5 4.8a1.6 1.6 0 0 1 2-1.1l14.6 3.4a1.6 1.6 0 0 1 1.1 2L22 9.5Z" fill="#ec4899" />
      <path d="m8 4.6 1.8 4M13 5.8l1.8 3.7M18 7l1.6 2.5" stroke="#ffffff" strokeWidth="1.5" strokeLinecap="round" />
      <path d="m10.5 12.8 5 2.2-5 2.2Z" fill="#ffffff" />
    </svg>
  );
}
function PhoneColorIcon({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <rect x="7" y="2.5" width="10" height="19" rx="2.2" fill="#0ea5e9" />
      <rect x="9" y="5.5" width="6" height="11" rx="0.8" fill="#e0f2fe" />
      <circle cx="12" cy="19" r="1" fill="#ffffff" />
    </svg>
  );
}
function CalendarColorIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <rect x="3" y="5" width="18" height="16" rx="2.5" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1.2" />
      <path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h13A2.5 2.5 0 0 1 21 7.5V11H3Z" fill="#ef4444" />
      <path d="M8 3v4M16 3v4" stroke="#ef4444" strokeWidth="2" strokeLinecap="round" />
      <circle cx="8" cy="15" r="1.3" fill="#3b82f6" />
      <circle cx="12" cy="15" r="1.3" fill="#22c55e" />
      <circle cx="16" cy="15" r="1.3" fill="#f59e0b" />
    </svg>
  );
}
function SmileColorIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <circle cx="12" cy="12" r="9.5" fill="#facc15" stroke="#eab308" strokeWidth="1.4" />
      <circle cx="8.8" cy="10" r="1.3" fill="#713f12" />
      <circle cx="15.2" cy="10" r="1.3" fill="#713f12" />
      <path d="M7.8 14.2a5.4 5.4 0 0 0 8.4 0" fill="none" stroke="#713f12" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

// ---------- helpers ----------
function toLocalInput(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
const plusHour = () => toLocalInput(new Date(Date.now() + 3600000));
const fmtHM = (d: Date) => d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

type DeleteAfter = { kind: "days"; days: number } | { kind: "at"; at: string } | undefined;
function buildDeleteAfter(sel: string, exact: string, timeZone?: string): DeleteAfter {
  if (!sel) return undefined;
  if (sel === "exata") {
    if (!exact) return undefined;
    const iso = panelInputToIso(exact, timeZone); return iso ? { kind: "at", at: iso } : undefined;
  }
  return { kind: "days", days: Number(sel) };
}

const DELETE_DAY_SELECT = (
  <>
    <option value="">Não apagar automaticamente</option>
    <option value="1">Após 1 dia</option>
    <option value="3">Após 3 dias</option>
    <option value="7">Após 7 dias</option>
    <option value="8">Após 8 dias</option>
    <option value="10">Após 10 dias</option>
    <option value="15">Após 15 dias</option>
    <option value="30">Após 30 dias</option>
    <option value="exata">Definir data e hora exata</option>
  </>
);

const DELETE_MIN_OPTIONS: [string, string][] = [
  ["", "Não apagar"],
  ["15", "15 min depois"], ["30", "30 min depois"], ["40", "40 min depois"],
  ["60", "1 h depois"], ["120", "2 h depois"], ["180", "3 h depois"],
  ["360", "6 h depois"], ["720", "12 h depois"], ["1440", "1 dia depois"],
  ["2880", "2 dias depois"], ["4320", "3 dias depois"], ["10080", "7 dias depois"],
];
function DeleteMinSelect({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  return (
    <select
      value={value === null ? "" : String(value)}
      onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
      style={{ width: "auto", margin: 0 }}
    >
      {DELETE_MIN_OPTIONS.map(([v, l]) => <option key={l} value={v}>{l}</option>)}
    </select>
  );
}

const INTERVAL_OPTIONS: [number, string][] = [
  [15, "15 min depois"], [30, "30 min depois"], [40, "40 min depois"], [60, "1 h depois"],
  [120, "2 h depois"], [180, "3 h depois"], [360, "6 h depois"], [720, "12 h depois"],
  [1440, "1 dia depois"], [2880, "2 dias depois"], [4320, "3 dias depois"], [10080, "7 dias depois"],
];

const SECOND_DELAYS: [number, string][] = [
  [15, "15 minutos"], [30, "30 minutos"], [60, "1 hora"], [120, "2 horas"], [180, "3 horas"],
  [360, "6 horas"], [720, "12 horas"], [1440, "24 horas"], [2880, "2 dias"], [10080, "7 dias"],
];

// Intervalo entre páginas (em segundos): a 1ª página sai no horário
// escolhido e as demais são escalonadas por este intervalo, na ordem de
// seleção. 0 = na hora exata, todas juntas.
const PAGE_INTERVAL_OPTIONS: [string, string][] = [
  ["0", "Na hora exata (todas juntas)"],
  ["60", "1 minuto"],
  ["180", "3 minutos"],
  ["300", "5 minutos"],
  ["600", "10 minutos"],
  ["900", "15 minutos"],
  ["1800", "30 minutos"],
];

// Intervalo entre páginas em chips (segundos e minutos) + personalizado,
// como na tela de referência. O valor é sempre em segundos.
const INTERVAL_SECOND_CHIPS = [10, 20, 30, 45];
const INTERVAL_MINUTE_CHIPS: [number, string][] = [
  [60, "1 min"], [180, "3 min"], [300, "5 min"], [600, "10 min"],
  [900, "15 min"], [1200, "20 min"], [1800, "30 min"], [3600, "1 hora"],
];
function IntervalChips({ value, onChange }: { value: number; onChange: (seconds: number) => void }) {
  const [customMin, setCustomMin] = useState(Math.floor(value / 60));
  const [customSec, setCustomSec] = useState(value % 60);
  useEffect(() => { setCustomMin(Math.floor(value / 60)); setCustomSec(value % 60); }, [value]);
  const chip = (seconds: number, label: string) => (
    <button
      key={label}
      type="button"
      className={`interval-chip${value === seconds ? " active" : ""}`}
      aria-pressed={value === seconds}
      onClick={() => onChange(seconds)}
    >
      {label}
    </button>
  );
  return (
    <div className="interval-box">
      <p className="interval-group">SEGUNDOS <span className="interval-warn">(mínimo recomendado: 10s)</span></p>
      <div className="interval-chips">{INTERVAL_SECOND_CHIPS.map((sec) => chip(sec, `${sec}s`))}</div>
      <p className="interval-group">MINUTOS</p>
      <div className="interval-chips">{INTERVAL_MINUTE_CHIPS.map(([sec, label]) => chip(sec, label))}</div>
      <p className="interval-group">PERSONALIZADO (MINUTOS + SEGUNDOS)</p>
      <div className="row">
        <input
          type="number" min={0} value={customMin} aria-label="Minutos personalizados"
          style={{ width: 92, margin: 0 }}
          onChange={(e) => { const m = Math.max(0, Number(e.target.value) || 0); setCustomMin(m); onChange(m * 60 + customSec); }}
        />
        <span style={{ fontSize: 14 }}>min</span>
        <input
          type="number" min={0} max={59} value={customSec} aria-label="Segundos personalizados"
          style={{ width: 92, margin: 0 }}
          onChange={(e) => { const sec = Math.min(59, Math.max(0, Number(e.target.value) || 0)); setCustomSec(sec); onChange(customMin * 60 + sec); }}
        />
        <span style={{ fontSize: 14 }}>s</span>
        {value === 0 && <span className="helptext" style={{ margin: 0 }}>0 = todas juntas, na hora exata.</span>}
      </div>
    </div>
  );
}

// "Deletar às" do 1º comentário: prazo depois que o comentário sair.
const COMMENT_DELETE_OPTIONS: [string, string][] = [
  ["", "Não deletar"],
  ["15", "15 min depois"], ["30", "30 min depois"], ["60", "1 h depois"],
  ["120", "2 h depois"], ["360", "6 h depois"], ["720", "12 h depois"],
  ["1440", "1 dia depois"], ["2880", "2 dias depois"], ["4320", "3 dias depois"],
  ["10080", "7 dias depois"],
];

// Prazo do "EXCLUIR POST" (segundo dropdown).
const DELETE_PRAZO_OPTIONS: [string, string][] = [
  ["15", "15 min depois"], ["30", "30 min depois"], ["60", "1 h depois"],
  ["120", "2 h depois"], ["360", "6 h depois"], ["720", "12 h depois"],
  ["1440", "1 dia depois"], ["2880", "2 dias depois"], ["4320", "3 dias depois"],
  ["10080", "7 dias depois"], ["21600", "15 dias depois"], ["43200", "30 dias depois"],
];

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="check" style={{ gap: 10 }}>
      <span className="switch">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span className="track" />
      </span>
      <span>{label}</span>
    </label>
  );
}

function FormatSeg({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  // FORMATO é um select, com o Feed como
  // "Post de Feed Normal" e Reels/Story como equivalentes no mesmo select.
  const FormatIcon = value === "reels" ? ClapperColorIcon : value === "story" ? PhoneColorIcon : ClipboardColorIcon;
  return (
    <>
      <label className="ag-label">FORMATO</label>
      <div className="ag-field-icon">
        <FormatIcon size={15} />
        <select value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="feed">Post de Feed Normal</option>
          <option value="reels">Post de Reels</option>
          <option value="story">Post de Story</option>
        </select>
      </div>
    </>
  );
}

// Mensagem honesta do "Publicar Agora": o servidor publica de verdade na
// mesma requisição e devolve o resumo real em r.publishNow (publicados /
// falhas / pendentes). Sem o resumo (resposta antiga), nada de prometer o
// que não aconteceu: os posts foram para a fila e o robô publica em seguida.
function publishNowMessage(r: any): { tipo: string; texto: string } {
  const p = r?.publishNow;
  if (!p) {
    return { tipo: "ok", texto: `${r.created.length} post(s) na fila para publicar agora — o robô publica no próximo ciclo. Veja em Fila de Posts.` };
  }
  const parts: string[] = [];
  if (p.published) parts.push(`✅ ${p.published} post(s) publicado(s) agora no Facebook`);
  if (p.failed) parts.push(`${p.failed} falharam — veja o erro em Fila de Posts (aba Falhas)`);
  if (p.pending) parts.push(`${p.pending} ficaram vencidos na fila e o robô publica no próximo ciclo`);
  if (p.scheduledLater) parts.push(`${p.scheduledLater} post(s) agendados pelo intervalo entre páginas`);
  if (!parts.length) parts.push("Nenhum post foi publicado agora");
  return { tipo: p.failed && !p.published ? "erro" : "ok", texto: parts.join(" · ") + "." };
}

// ---------- POST ÚNICO ----------
type RepubRow = { intervalMin: number; deleteMin: number | null };

function SinglePost({
  pages, groups, accounts, applyTpl, onStateChange, initialDate,
}: {
  pages: any[]; groups: any[]; accounts: any[];
  applyTpl: { message: string; firstComment: string; nonce: number } | null;
  onStateChange: (message: string, firstComment: string) => void;
  initialDate?: string | null;
}) {
  const [sel, setSel] = useState<number[]>([]);
  const [postType, setPostType] = useState("feed");
  const [message, setMessage] = useState("");
  const [keep, setKeep] = useState(false);
  const [mediaUrls, setMediaUrls] = useState<string[]>([]);
  const [previewUrls, setPreviewUrls] = useState<string[]>([]);
  const [mediaBusy, setMediaBusy] = useState(false);
  const [commentBusy, setCommentBusy] = useState(false);
  const [mediaKey, setMediaKey] = useState(0);
  const [firstComment, setFirstComment] = useState("");
  const [commentMode, setCommentMode] = useState<"mesmo" | "variar" | "por-pagina">("mesmo");
  const [commentVariants, setCommentVariants] = useState<string[]>(["", ""]);
  const [commentByPage, setCommentByPage] = useState<Record<number, string>>({});
  const [fcExpanded, setFcExpanded] = useState(false);
  const [commentDelay, setCommentDelay] = useState(0);
  const [commentDeleteSel, setCommentDeleteSel] = useState("");
  const [firstCommentImage, setFirstCommentImage] = useState<string[]>([]);
  const [showSecond, setShowSecond] = useState(false);
  const [secondComment, setSecondComment] = useState("");
  const [secondDelay, setSecondDelay] = useState(60);
  const [when, setWhen] = useState(initialDate ? `${initialDate}T09:00` : plusHour());
  const [timeZone, setTimeZone] = usePanelTimeZone();
  const [useGrid, setUseGrid] = useState(false);
  const [gridCount, setGridCount] = useState(1);
  const [pageInterval, setPageInterval] = useState(DEFAULT_PAGE_INTERVAL_SECONDS);
  const [showOptions, setShowOptions] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [delMode, setDelMode] = useState<"" | "prazo" | "exata">("");
  const [delPrazo, setDelPrazo] = useState("1440");
  const [delExact, setDelExact] = useState("");
  const [link, setLink] = useState("");
  const [repubOn, setRepubOn] = useState(false);
  const [firstDeleteMin, setFirstDeleteMin] = useState<number | null>(60);
  const [repubRows, setRepubRows] = useState<RepubRow[]>([]);
  const [repTimes, setRepTimes] = useState(2);
  const [repInterval, setRepInterval] = useState(1440);
  const [msg, setMsg] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [busyMode, setBusyMode] = useState<"now" | "schedule" | null>(null);
  const msgRef = useRef<HTMLTextAreaElement>(null);
  const fcRef = useRef<HTMLTextAreaElement>(null);
  const scRef = useRef<HTMLTextAreaElement>(null);
  const prefsRef = useRef<AgendarPrefs>({});
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  const [selectionReady, setSelectionReady] = useState(false);

  // Padrões persistentes: última data/horário, intervalo entre páginas
  // (padrão 1 minuto) e páginas selecionadas — tudo sobrevive a atualizar
  // a página. A data vinda do Calendário (?date=) tem prioridade.
  useEffect(() => {
    let prefs: AgendarPrefs = {};
    try { prefs = parseAgendarPrefs(localStorage.getItem(AGENDAR_PREFS_KEY)); } catch { /* ignore */ }
    prefsRef.current = prefs;
    if (!initialDate && prefs.when) setWhen(prefs.when);
    if (prefs.pageIntervalSeconds !== undefined) setPageInterval(prefs.pageIntervalSeconds);
    setPrefsLoaded(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Seleção inicial das páginas assim que a lista chega: preferência salva
  // ou o padrão combinado, na ordem exata.
  useEffect(() => {
    if (!prefsLoaded || selectionReady || !pages.length) return;
    setSel(resolveInitialSelection(pages, prefsRef.current));
    setSelectionReady(true);
  }, [prefsLoaded, selectionReady, pages]);

  // Guardar os padrões a cada mudança (só depois de restaurar, para não
  // sobrescrever o salvo com os valores iniciais da tela).
  useEffect(() => {
    if (!prefsLoaded) return;
    const prefs: AgendarPrefs = {
      when,
      pageIntervalSeconds: pageInterval,
      selectedPageNames: selectionReady
        ? namesForSelection(pages, sel)
        : prefsRef.current.selectedPageNames,
    };
    prefsRef.current = prefs;
    try { localStorage.setItem(AGENDAR_PREFS_KEY, serializeAgendarPrefs(prefs)); } catch { /* ignore */ }
  }, [prefsLoaded, selectionReady, when, pageInterval, sel, pages]);

  // Restaurar "Manter legenda e comentário" salvo.
  useEffect(() => {
    try {
      const raw = localStorage.getItem("agendar_keep");
      if (raw) {
        const saved = JSON.parse(raw);
        if (saved.keep) {
          setKeep(true);
          if (saved.message) setMessage(saved.message);
          if (saved.firstComment) setFirstComment(saved.firstComment);
        }
      }
    } catch { /* ignore */ }
  }, []);

  useEffect(() => { if (applyTpl) { setMessage(applyTpl.message); setFirstComment(applyTpl.firstComment || ""); } }, [applyTpl]);
  useEffect(() => { onStateChange(message, firstComment); }, [message, firstComment, onStateChange]);

  function insertInMessage(text: string, wrapSelection = false) {
    const el = msgRef.current;
    if (wrapSelection && el && el.selectionStart !== el.selectionEnd) {
      const s = el.selectionStart ?? 0, e = el.selectionEnd ?? 0;
      const next = message.slice(0, s) + "[" + message.slice(s, e) + "|]" + message.slice(e);
      setMessage(next);
      return;
    }
    const { next, cursor } = insertAtCursor(el, message, text);
    setMessage(next);
    requestAnimationFrame(() => { if (el) { el.focus(); el.setSelectionRange(cursor, cursor); } });
  }

  function resetAll() {
    // Limpa o conteúdo, mas mantém meus padrões: páginas selecionadas,
    // data/horário e intervalo entre páginas continuam como estão.
    setPostType("feed"); setMessage(""); setMediaUrls([]); setPreviewUrls([]);
    setFirstComment(""); setCommentMode("mesmo"); setCommentVariants(["", ""]); setCommentByPage({});
    setCommentDelay(0); setCommentDeleteSel("");
    setFirstCommentImage([]); setShowSecond(false); setSecondComment("");
    setSecondDelay(60); setUseGrid(false); setGridCount(1);
    setDelMode(""); setDelPrazo("1440"); setDelExact(""); setLink("");
    setRepubOn(false); setFirstDeleteMin(60); setRepubRows([]);
    setMediaKey((k) => k + 1);
  }

  function buildPayload(publishNow: boolean) {
    let deleteAfter: DeleteAfter;
    let republish: any;
    if (repubOn) {
      // Com PUBLICAR DE NOVO ligado, a exclusão vem das linhas de republicação.
      if (firstDeleteMin !== null) {
        if (!useGrid && when) deleteAfter = { kind: "at", at: new Date((parsePanelDateTime(when, timeZone)?.getTime() ?? Date.now()) + firstDeleteMin * 60000).toISOString() };
        else deleteAfter = { kind: "days", days: Math.max(1, Math.round(firstDeleteMin / 1440)) };
      }
      if (repubRows.length) {
        let acc = 0;
        const offsetsMinutes: number[] = [];
        const deleteOffsetsMinutes: (number | null)[] = [];
        for (const r of repubRows) { acc += r.intervalMin; offsetsMinutes.push(acc); deleteOffsetsMinutes.push(r.deleteMin); }
        republish = { offsetsMinutes, deleteOffsetsMinutes };
      }
    } else {
      // EXCLUIR POST: o select fica sempre visível nas Opções (igual ao
      // print); "Não apagar automaticamente" = valor vazio = sem exclusão.
      if (delMode === "prazo") deleteAfter = { kind: "minutes", minutes: Number(delPrazo) } as any;
      else if (delMode === "exata" && delExact) { const iso = panelInputToIso(delExact, timeZone); if (iso) deleteAfter = { kind: "at", at: iso }; }
    }
    return {
      pageIds: sel,
      message,
      // Com mídia selecionada o link fica desabilitado (aviso na tela).
      link: !mediaUrls.length && link ? link : undefined,
      mediaUrls,
      postType,
      publishNow: publishNow || undefined,
      pageIntervalSeconds: pageInterval,
      scheduledAt: !publishNow && !useGrid ? (when ? panelInputToIso(when, timeZone) ?? undefined : undefined) : undefined,
      useGrid: !publishNow && useGrid ? true : undefined,
      gridCount: !publishNow && useGrid ? gridCount : undefined,
      firstComment: firstComment || undefined,
      firstCommentMode: commentMode,
      firstCommentVariants: commentMode === "variar" ? commentVariants : undefined,
      firstCommentByPage: commentMode === "por-pagina"
        ? Object.fromEntries(Object.entries(commentByPage).map(([k, v]) => [k, v]))
        : undefined,
      firstCommentDelayMinutes: commentDelay || undefined,
      firstCommentDeleteAfterMinutes: commentDeleteSel ? Number(commentDeleteSel) : undefined,
      firstCommentImage: firstCommentImage[0] || undefined,
      secondComment: showSecond && secondComment ? secondComment : undefined,
      secondCommentDelayMinutes: showSecond && secondComment ? secondDelay : undefined,
      deleteAfter,
      republish,
    };
  }

  async function submit(publishNow: boolean) {
    if (!publishNow && !useGrid && when) {
      const err = pastScheduleError(parsePanelDateTime(when, timeZone));
      if (err) { setMsg({ tipo: "erro", texto: err }); return; }
    }
    setBusy(true); setBusyMode(publishNow ? "now" : "schedule"); setMsg(null);
    const r = await api("/api/posts", { method: "POST", body: JSON.stringify(buildPayload(publishNow)) });
    setBusy(false); setBusyMode(null);
    if (r.ok) {
      if (publishNow) {
        const toast = publishNowToastText(r);
        if (toast) showToast(toast); else setMsg(publishNowMessage(r));
      } else showToast(scheduledToastText(r.created.length));
      if (keep) {
        try { localStorage.setItem("agendar_keep", JSON.stringify({ keep: true, message, firstComment })); } catch { /* ignore */ }
      } else {
        resetAll();
      }
    } else setMsg({ tipo: "erro", texto: r.error || "Não foi possível salvar o post." });
  }

  function toggleKeep(v: boolean) {
    setKeep(v);
    try {
      if (v) localStorage.setItem("agendar_keep", JSON.stringify({ keep: true, message, firstComment }));
      else localStorage.setItem("agendar_keep", JSON.stringify({ keep: false }));
    } catch { /* ignore */ }
  }

  function fillRepeat() {
    const rows: RepubRow[] = [];
    for (let i = 0; i < repTimes - 1; i++) rows.push({ intervalMin: repInterval, deleteMin: 60 });
    // "Repetir N vezes" = N publicações no total → N-1 linhas extras além da 1ª.
    setRepubRows(rows.length ? rows : [{ intervalMin: repInterval, deleteMin: 60 }]);
  }

  // Linha do tempo textual das republicações.
  const timeline = (() => {
    if (!repubOn) return null;
    const total = (1 + repubRows.length) * sel.length * (useGrid ? gridCount : 1);
    const summary = `${1 + repubRows.length} publicações × ${sel.length} páginas = ${total} posts na Fila`;
    if (useGrid || !when) return { text: "As publicações seguem a grade de horários da página.", summary };
    const base = new Date(when);
    const parts: string[] = [];
    let cursor = new Date(base);
    parts.push(`▲ ${fmtHM(cursor)} publica`);
    if (firstDeleteMin !== null) parts.push(`✕ ${fmtHM(new Date(cursor.getTime() + firstDeleteMin * 60000))} apaga`);
    for (const r of repubRows) {
      cursor = new Date(cursor.getTime() + r.intervalMin * 60000);
      parts.push(`▲ ${fmtHM(cursor)} publica`);
      if (r.deleteMin !== null) parts.push(`✕ ${fmtHM(new Date(cursor.getTime() + r.deleteMin * 60000))} apaga`);
    }
    return { text: parts.join(" "), summary };
  })();

  const firstPage = pages.find((p) => p.id === sel[0]);
  const previewComment = commentMode === "variar"
    ? (commentVariants.find((v) => v.trim()) || "")
    : commentMode === "por-pagina"
      ? (sel[0] !== undefined ? commentByPage[sel[0]] || "" : "")
      : firstComment;
  const uploading = mediaBusy || commentBusy;

  return (
    <div className="cols2 agendar">
      <div>
        {msg && <div className={`alert ${msg.tipo}`}>{msg.texto}</div>}
        <div className="card agendar-card">
          <label className="ag-label">ONDE VOCÊ QUER PUBLICAR?</label>
          <PagePicker pages={pages} groups={groups} accounts={accounts} value={sel} onChange={setSel} />
          <FormatSeg value={postType} onChange={setPostType} />

          <label className="ag-label ag-link-label">
            <Link2 size={13} color="#38bdf8" aria-hidden />
            <span>COMPARTILHAR LINK</span>
            <span className="ag-label-soft">(Opcional — apenas Facebook)</span>
          </label>
          <input
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="Cole o link aqui (ex: https://facebook.com/post/...)"
            disabled={mediaUrls.length > 0}
          />
          {mediaUrls.length > 0 && (
            <p className="link-warning">⚠️ Link desabilitado enquanto há uma mídia selecionada.</p>
          )}

          <div className="media-head">
            <label className="ag-label" style={{ margin: 0 }}>MÍDIA (FOTOS OU VÍDEOS)</label>
            <span className="media-count">{mediaUrls.length} MÍDIA{mediaUrls.length === 1 ? "" : "S"}</span>
            {mediaUrls.length > 0 && (
              <button
                type="button"
                className="media-clear"
                onClick={() => { setMediaUrls([]); setPreviewUrls([]); setMediaKey((k) => k + 1); }}
              >
                Remover todas
              </button>
            )}
          </div>
          <MediaUploader
            key={`media-${mediaKey}`}
            value={mediaUrls}
            onChange={setMediaUrls}
            onBusyChange={setMediaBusy}
            onPreviewChange={setPreviewUrls}
          />

          <div className="options-head" style={{ marginTop: 14 }}>
            <label className="ag-label" style={{ margin: 0 }}>LEGENDA DO POST</label>
            <button type="button" className="expand-link" onClick={() => setExpanded((x) => !x)}>
              <Expand size={13} color="#8b7bff" aria-hidden /> {expanded ? "Recolher" : "Expandir (Ver Tudo)"}
            </button>
          </div>
          <textarea
            ref={msgRef}
            className="captionarea"
            rows={expanded ? 16 : 5}
            placeholder="O que você quer compartilhar hoje? (Cole um link para gerar a prévia automaticamente)"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
          <div className="captionbar">
            <EmojiButton textareaRef={msgRef} value={message} onChange={setMessage} label={<SmileColorIcon size={20} />} className="caption-icon-btn" />
            <button type="button" className="caption-icon-btn caption-hash-btn" title="Inserir #" aria-label="Inserir #" onClick={() => insertInMessage("#")}><Hash size={18} color="currentColor" aria-hidden /></button>
            {expanded && (
              <>
                <button type="button" className="caption-text-btn" onClick={() => insertInMessage("[Olá|Oi]", true)}>Spintax</button>
                <button type="button" className="caption-text-btn" onClick={() => insertInMessage("{nome}")}>{"{Nome}"}</button>
              </>
            )}
            <span className="spacer" />
            <span className="charcount">{message.length} caractere{message.length === 1 ? "" : "s"}</span>
          </div>

          <div className="options-head comment-head">
            <label className="ag-comment-title">
              Primeiro Comentário <span className="ag-comment-soft">(Opcional)</span>
            </label>
            <span className="comment-head-actions">
              <button type="button" className="expand-link" onClick={() => setFcExpanded((x) => !x)}>
                <Expand size={13} color="#8b7bff" aria-hidden /> {fcExpanded ? "Recolher" : "Expandir"}
              </button>
              {commentMode === "mesmo" && (
                <EmojiButton textareaRef={fcRef} value={firstComment} onChange={setFirstComment} label={<SmileColorIcon size={20} />} className="caption-icon-btn" />
              )}
            </span>
          </div>
          <div className="comment-modes" role="tablist" aria-label="Modo do primeiro comentário">
            <button type="button" role="tab" aria-selected={commentMode === "mesmo"} className={commentMode === "mesmo" ? "active" : ""} onClick={() => setCommentMode("mesmo")}>Mesmo em todas</button>
            <button type="button" role="tab" aria-selected={commentMode === "variar"} className={commentMode === "variar" ? "active" : ""} onClick={() => setCommentMode("variar")}>Variar</button>
            <button type="button" role="tab" aria-selected={commentMode === "por-pagina"} className={commentMode === "por-pagina" ? "active" : ""} onClick={() => setCommentMode("por-pagina")}>Um por página</button>
          </div>

          {commentMode === "mesmo" && (
            <div className="comment-row">
              <textarea
                ref={fcRef}
                className="comment-textarea"
                rows={fcExpanded ? 8 : 3}
                placeholder="Adicione hashtags ou um comentário fixado..."
                value={firstComment}
                onChange={(e) => setFirstComment(e.target.value)}
              />
              <MediaUploader
                key={`fcimg-${mediaKey}`}
                value={firstCommentImage}
                onChange={setFirstCommentImage}
                max={1}
                showUrlField={false}
                onBusyChange={setCommentBusy}
              />
            </div>
          )}
          {commentMode === "variar" && (
            <div>
              <p className="helptext">Cada página recebe uma variação, em rodízio na ordem de seleção (página 1 → variação 1, página 2 → variação 2, e assim por diante).</p>
              {commentVariants.map((v, i) => (
                <div key={i}>
                  <label>Variação {i + 1}</label>
                  <textarea
                    rows={fcExpanded ? 6 : 2}
                    placeholder={`Texto da variação ${i + 1}...`}
                    value={v}
                    onChange={(e) => setCommentVariants((vs) => vs.map((x, j) => (j === i ? e.target.value : x)))}
                  />
                  {commentVariants.length > 1 && (
                    <button type="button" className="btn sec small" style={{ marginBottom: 10 }} onClick={() => setCommentVariants((vs) => vs.filter((_, j) => j !== i))}>
                      Tirar variação {i + 1}
                    </button>
                  )}
                </div>
              ))}
              <button type="button" className="btn sec small" onClick={() => setCommentVariants((vs) => [...vs, ""])}>
                + Adicionar variação
              </button>
            </div>
          )}
          {commentMode === "por-pagina" && (
            <div>
              {sel.length === 0 && <p className="helptext">Selecione as páginas acima para escrever um comentário para cada uma.</p>}
              {sel.map((pageId, i) => {
                const page = pages.find((p) => p.id === pageId);
                return (
                  <div key={pageId}>
                    <label>{i + 1}. {page?.name || `Página ${pageId}`}</label>
                    <textarea
                      rows={fcExpanded ? 6 : 2}
                      placeholder={`Comentário para ${page?.name || "esta página"}...`}
                      value={commentByPage[pageId] || ""}
                      onChange={(e) => setCommentByPage((m) => ({ ...m, [pageId]: e.target.value }))}
                    />
                  </div>
                );
              })}
            </div>
          )}

          {commentMode !== "mesmo" && (
            <div className="comment-upload-row">
              <MediaUploader
                key={`fcimg-${mediaKey}`}
                value={firstCommentImage}
                onChange={setFirstCommentImage}
                max={1}
                showUrlField={false}
                onBusyChange={setCommentBusy}
              />
            </div>
          )}

          <div className="comment-delete-strip">
            <span className="comment-delete-label"><Trash2 size={15} color="#f59e0b" aria-hidden /> Deletar às:</span>
            <select value={commentDeleteSel} onChange={(e) => setCommentDeleteSel(e.target.value)} aria-label="Deletar o primeiro comentário">
              {COMMENT_DELETE_OPTIONS.map(([v, l]) => <option key={l} value={v}>{l}</option>)}
            </select>
          </div>

          <div className="comment-delay-box">
            <span className="comment-delay-label"><Clock3 size={15} color="#a78bfa" aria-hidden /> Atrasar comentário:</span>
            <input
              type="number" min={0} max={10080} value={commentDelay} aria-label="Atrasar comentário em minutos"
              onChange={(e) => setCommentDelay(Math.min(10080, Math.max(0, Number(e.target.value) || 0)))}
            />
            <span className="comment-delay-unit">min após o post</span>
          </div>

          {!showSecond ? (
            <button type="button" className="second-comment-btn" onClick={() => setShowSecond(true)}>
              + Adicionar 2º comentário (em outro horário)
            </button>
          ) : (
            <div style={{ marginTop: 14 }}>
              <label>Segundo Comentário (Opcional)</label>
              <textarea
                ref={scRef}
                rows={2}
                placeholder="Ex: Gostou? Salva o post para fazer depois! 😉"
                value={secondComment}
                onChange={(e) => setSecondComment(e.target.value)}
              />
              <div className="row">
                <EmojiButton textareaRef={scRef} value={secondComment} onChange={setSecondComment} />
                <button type="button" className="btn sec small" onClick={() => { setShowSecond(false); setSecondComment(""); }}>Remover 2º comentário</button>
              </div>
              <div className="row" style={{ marginTop: 10 }}>
                <span style={{ fontSize: 14 }}>Publicar</span>
                <select value={secondDelay} onChange={(e) => setSecondDelay(Number(e.target.value))} style={{ width: "auto", margin: 0 }}>
                  {SECOND_DELAYS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
                <span style={{ fontSize: 14 }}>depois que o post for publicado</span>
              </div>
            </div>
          )}
        </div>

        <div className="card agendar-card options-card">
          <div className="options-head">
            <h2 style={{ margin: 0, display: "flex", alignItems: "center", gap: 8 }}>
              <Settings2 size={18} color="#a78bfa" aria-hidden /> Opções do post
            </h2>
            <button type="button" className="expand-link" onClick={() => setShowOptions((o) => !o)}>
              <PanelRightClose size={13} color="#8b7bff" aria-hidden /> {showOptions ? "Esconder" : "Mostrar"}
            </button>
          </div>
          {showOptions && (
          <div style={{ marginTop: 14 }}>
          <Toggle checked={useGrid} onChange={setUseGrid} label="Usar Grade de Horários" />
          <label className="ag-label ag-label-icon" style={{ marginTop: 14 }}>
            <CalendarColorIcon size={14} /> AGENDAR POST
          </label>
          {useGrid ? (
            <>
              <label>Quantidade de posts na grade</label>
              <input type="number" min={1} max={30} value={gridCount} onChange={(e) => setGridCount(Math.min(30, Math.max(1, Number(e.target.value) || 1)))} />
            </>
          ) : (
            <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
              <div className="ag-field-icon">
                <Clock3 size={15} color="#38bdf8" aria-hidden />
                <input className="schedule-input" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
              </div>
              <TimezoneSelect value={timeZone} onChange={setTimeZone} />
            </div>
          )}

          <Toggle checked={keep} onChange={toggleKeep} label="Manter legenda e comentário" />

          <label className="ag-label ag-label-icon" style={{ marginTop: 12 }}><Timer size={14} color="#2dd4bf" aria-hidden /> INTERVALO ENTRE PÁGINAS</label>
          <IntervalChips value={pageInterval} onChange={setPageInterval} />

          <label className="ag-label ag-label-icon" style={{ marginTop: 12 }}><Trash2 size={14} color="#fb7185" aria-hidden /> EXCLUIR POST</label>
          <div className="delete-post-row">
            <select value={delMode} onChange={(e) => setDelMode(e.target.value as "" | "prazo" | "exata")} aria-label="Excluir post">
              <option value="">Não apagar automaticamente</option>
              <option value="prazo">Apagar após um prazo</option>
              <option value="exata">Definir data e hora exata</option>
            </select>
            <select
              value={delMode === "prazo" ? delPrazo : ""}
              onChange={(e) => setDelPrazo(e.target.value)}
              disabled={delMode !== "prazo"}
              aria-label="Prazo para excluir o post"
            >
              <option value="" disabled hidden></option>
              {DELETE_PRAZO_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
          {delMode === "exata" && <input type="datetime-local" value={delExact} onChange={(e) => setDelExact(e.target.value)} />}

          <div className="republish-card">
            <span className="badge novo republish-badge">NOVO</span>
            <div className="options-head">
              <span className="republish-title"><Repeat2 size={16} color="#e879f9" aria-hidden /> PUBLICAR DE NOVO</span>
              <span className="switch">
                <input type="checkbox" checked={repubOn} onChange={(e) => setRepubOn(e.target.checked)} aria-label="Publicar de novo" />
                <span className="track" />
              </span>
            </div>
            <p className="helptext" style={{ margin: "6px 0 0" }}>O mesmo post sai de novo nas mesmas páginas.</p>
          </div>
          {repubOn && (
            <div>
              <div className="row" style={{ margin: "8px 0" }}>
                <span style={{ fontSize: 14, flex: 1 }}>1ª — no horário do post</span>
                <span style={{ fontSize: 13, color: "var(--muted)" }}>Apagar:</span>
                <DeleteMinSelect value={firstDeleteMin} onChange={setFirstDeleteMin} />
              </div>
              {repubRows.map((r, i) => (
                <div key={i} className="row" style={{ margin: "8px 0" }}>
                  <span style={{ fontSize: 14 }}>{i + 2}ª —</span>
                  <select
                    value={r.intervalMin}
                    onChange={(e) => setRepubRows((rows) => rows.map((x, j) => j === i ? { ...x, intervalMin: Number(e.target.value) } : x))}
                    style={{ width: "auto", margin: 0 }}
                  >
                    {INTERVAL_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                  <span style={{ fontSize: 13, color: "var(--muted)" }}>Apagar:</span>
                  <DeleteMinSelect
                    value={r.deleteMin}
                    onChange={(v) => setRepubRows((rows) => rows.map((x, j) => j === i ? { ...x, deleteMin: v } : x))}
                  />
                  <button type="button" className="btn sec small" onClick={() => setRepubRows((rows) => rows.filter((_, j) => j !== i))}>Tirar este horário</button>
                </div>
              ))}
              <button type="button" className="btn sec small" onClick={() => setRepubRows((rows) => [...rows, { intervalMin: 1440, deleteMin: 60 }])}>
                + Adicionar horário
              </button>
              <div className="row" style={{ marginTop: 12 }}>
                <span style={{ fontSize: 14 }}>Repetir</span>
                <input type="number" min={2} max={20} value={repTimes} onChange={(e) => setRepTimes(Math.min(20, Math.max(2, Number(e.target.value) || 2)))} style={{ width: 80, margin: 0 }} />
                <span style={{ fontSize: 14 }}>vezes a cada</span>
                <select value={repInterval} onChange={(e) => setRepInterval(Number(e.target.value))} style={{ width: "auto", margin: 0 }}>
                  {INTERVAL_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
                <button type="button" className="btn sec small" onClick={fillRepeat}>Preencher</button>
              </div>
              {timeline && (
                <>
                  <div className="timeline">{timeline.text}</div>
                  <p className="helptext">{timeline.summary}</p>
                </>
              )}
            </div>
          )}
          </div>
          )}
        </div>

        <div className="row" style={{ justifyContent: "flex-end" }}>
          <button type="button" className="clear-all-btn" onClick={resetAll}>Limpar tudo</button>
        </div>
        <div className="ag-actions">
          <button type="button" className="btn green ag-zap-btn" disabled={busy || uploading || !sel.length} onClick={() => submit(true)}>
            {busy ? (busyMode === "now" ? "Publicando…" : "Aguarde…") : <><Zap size={15} color="#facc15" fill="#fde047" aria-hidden /> Publicar Agora</>}
          </button>
          <button
            type="button" className="btn"
            disabled={busy || uploading || !sel.length || (!useGrid && !when)}
            onClick={() => submit(false)}
          >
            {busy && busyMode === "schedule" ? "Agendando…" : "Agendar"}
          </button>
        </div>
      </div>

      <aside className="preview">
        <h2>Preview da Publicação</h2>
        {!firstPage ? (
          <p className="sub" style={{ textAlign: "center", margin: "34px 0" }}>Selecione pelo menos uma página para ver o preview.</p>
        ) : (
        <>
        <div className="row" style={{ justifyContent: "space-between", marginBottom: 8 }}>
          <strong>{firstPage.name}</strong>
          <span className="badge agendado">{postType.toUpperCase()}</span>
        </div>
        <p style={{ whiteSpace: "pre-wrap", margin: "0 0 12px", color: message ? "var(--text)" : "var(--muted)" }}>
          {message || "O que você quer compartilhar hoje?"}
        </p>
        {previewUrls.length === 0 && mediaUrls.length === 0 ? (
          <div className="empty">Nenhuma mídia selecionada</div>
        ) : (
          <>
            {(previewUrls[0] || mediaUrls[0]) && (
              (previewUrls[0] || mediaUrls[0]).match(/\.(mp4|webm|mov)(\?|$)/i)
                ? <video className="preview-media" src={previewUrls[0] || mediaUrls[0]} muted playsInline preload="metadata" />
                : <img className="preview-media" src={previewUrls[0] || mediaUrls[0]} alt="Prévia da mídia" />
            )}
            {(previewUrls.length > 1 ? previewUrls : mediaUrls).length > 1 && (
              <div className="preview-grid">
                {(previewUrls.length > 1 ? previewUrls : mediaUrls).slice(1).map((u, i) => (
                  u.match(/\.(mp4|webm|mov)(\?|$)/i)
                    ? <video key={i} className="preview-media" src={u} muted playsInline preload="metadata" />
                    : <img key={i} className="preview-media" src={u} alt="Prévia da mídia" />
                ))}
              </div>
            )}
          </>
        )}
        {link && <p className="mono" style={{ marginTop: 10 }}>🔗 {link}</p>}
        {previewComment && (
          <div style={{ marginTop: 12, borderTop: "1px solid var(--border)", paddingTop: 10 }}>
            <label>1º COMENTÁRIO</label>
            <p style={{ whiteSpace: "pre-wrap", margin: 0 }}>{previewComment}</p>
          </div>
        )}
        </>
        )}
      </aside>
    </div>
  );
}

// ---------- EM LOTE ----------
function BatchTab({ pages, groups, accounts }: { pages: any[]; groups: any[]; accounts: any[] }) {
  const [timeZone, setTimeZone] = usePanelTimeZone();
  const [sel, setSel] = useState<number[]>([]);
  const [postType, setPostType] = useState("feed");
  const [items, setItems] = useState<BatchItem[]>([]);
  const [batchBusy, setBatchBusy] = useState(false);
  const [start, setStart] = useState(plusHour());
  const [intervalMin, setIntervalMin] = useState(60);
  const [msg, setMsg] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  const hasError = items.some((i) => i.status === "erro");
  const ready = items.filter((i) => i.status === "enviado" && i.url);

  async function submit() {
    const err = pastScheduleError(parsePanelDateTime(start, timeZone));
    if (err) { setMsg({ tipo: "erro", texto: err }); return; }
    setBusy(true); setMsg(null);
    const base = parsePanelDateTime(start, timeZone)!.getTime();
    const payloadItems = ready.map((it, i) => ({
      message: it.caption,
      mediaUrls: [it.url!],
      scheduledAt: new Date(base + i * intervalMin * 60000).toISOString(),
    }));
    const r = await api("/api/posts", { method: "POST", body: JSON.stringify({ pageIds: sel, postType, items: payloadItems }) });
    setBusy(false);
    if (r.ok) showToast(scheduledToastText(r.created.length));
    else setMsg({ tipo: "erro", texto: r.error || "Não foi possível agendar o lote." });
  }

  return (
    <div className="card agendar-card">
      {msg && <div className={`alert ${msg.tipo}`}>{msg.texto}</div>}
      <PagePicker pages={pages} groups={groups} accounts={accounts} value={sel} onChange={setSel} />
      <FormatSeg value={postType} onChange={setPostType} />
      <BatchUploader onChange={setItems} onBusyChange={setBatchBusy} />
      <div className="row" style={{ marginTop: 12 }}>
        <div className="col">
          <label>Data e hora do primeiro post</label>
          <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            <input type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} style={{ width: "auto" }} />
            <TimezoneSelect value={timeZone} onChange={setTimeZone} />
          </div>
        </div>
        <div className="col">
          <label>Intervalo entre posts (minutos)</label>
          <input type="number" min={0} value={intervalMin} onChange={(e) => setIntervalMin(Math.max(0, Number(e.target.value) || 0))} />
        </div>
      </div>
      <button
        type="button" className="btn"
        disabled={busy || batchBusy || hasError || !sel.length || !ready.length || !start}
        onClick={submit}
      >
        {busy ? "Agendando…" : `Agendar Lote (${ready.length} ${ready.length === 1 ? "post" : "posts"})`}
      </button>
      {hasError && <p className="helptext">Há arquivos com erro de envio — tente de novo ou remova o item para liberar o agendamento.</p>}
    </div>
  );
}

// ---------- VIA CSV ----------
function CsvTab({ pages, groups, accounts }: { pages: any[]; groups: any[]; accounts: any[] }) {
  const [timeZone, setTimeZone] = usePanelTimeZone();
  const [sel, setSel] = useState<number[]>([]);
  const [postType, setPostType] = useState("feed");
  const [parsed, setParsed] = useState<{ items: CsvPostItem[]; errors: string[] } | null>(null);
  const [msg, setMsg] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function onFile(f: File | null) {
    if (!f) return;
    const text = await f.text();
    setParsed(parseCsvPosts(text, timeZone));
    setMsg(null);
  }

  async function submit() {
    if (!parsed) return;
    if (parsed.items.some((it) => it.scheduledAt && pastScheduleError(parsePanelDateTime(it.scheduledAt)))) {
      setMsg({ tipo: "erro", texto: "Esse horário já passou. Escolha um horário a partir de agora." });
      return;
    }
    setBusy(true); setMsg(null);
    const items = parsed.items.map((it) => ({
      message: it.message,
      link: it.link,
      mediaUrls: it.mediaUrls,
      scheduledAt: it.scheduledAt || plusHourIso(),
    }));
    const r = await api("/api/posts", { method: "POST", body: JSON.stringify({ pageIds: sel, postType, items }) });
    setBusy(false);
    if (r.ok) showToast(scheduledToastText(r.created.length));
    else setMsg({ tipo: "erro", texto: r.error || "Não foi possível importar o CSV." });
  }
  function plusHourIso() { return new Date(Date.now() + 3600000).toISOString(); }

  return (
    <div className="card agendar-card">
      {msg && <div className={`alert ${msg.tipo}`}>{msg.texto}</div>}
      <h2>Importar posts via CSV</h2>
      <p className="helptext">
        Formato do arquivo: cabeçalho <span className="mono">legenda,link,midia,data_hora</span> — uma linha por post.
        A coluna <span className="mono">data_hora</span> aceita <span className="mono">AAAA-MM-DD HH:MM</span> ou ISO;
        <span className="mono"> midia</span> é uma URL única por linha. O separador pode ser vírgula ou ponto-e-vírgula
        (detectado pelo cabeçalho). Linhas sem data_hora entram com o horário de daqui a 1 hora.
      </p>
      <input ref={fileRef} type="file" accept=".csv,text/csv" style={{ display: "none" }} onChange={(e) => { void onFile(e.target.files?.[0] || null); e.target.value = ""; }} />
      <div className="row" style={{ gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <button type="button" className="btn sec" onClick={() => fileRef.current?.click()}>Escolher arquivo CSV</button>
        <TimezoneSelect value={timeZone} onChange={setTimeZone} />
      </div>
      {parsed && (
        <div style={{ marginTop: 14 }}>
          <p style={{ margin: "0 0 8px" }}>
            <strong>{parsed.items.length}</strong> linha(s) válida(s)
            {parsed.errors.length > 0 && <> · <strong>{parsed.errors.length}</strong> erro(s)/aviso(s)</>}
          </p>
          {parsed.errors.map((e, i) => <div key={i} className="alert aviso" style={{ marginBottom: 6 }}>{e}</div>)}
          {parsed.items.length > 0 && (
            <table>
              <thead><tr><th>#</th><th>Legenda</th><th>Link</th><th>Mídia</th><th>Data/Hora</th></tr></thead>
              <tbody>
                {parsed.items.slice(0, 50).map((it, i) => (
                  <tr key={i}>
                    <td>{i + 1}</td>
                    <td>{it.message ? (it.message.length > 60 ? it.message.slice(0, 60) + "…" : it.message) : "—"}</td>
                    <td className="mono">{it.link || "—"}</td>
                    <td className="mono">{it.mediaUrls[0] || "—"}</td>
                    <td>{it.scheduledAt ? new Date(it.scheduledAt).toLocaleString("pt-BR") : "daqui a 1 hora"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
      <div style={{ marginTop: 14 }}>
        <PagePicker pages={pages} groups={groups} accounts={accounts} value={sel} onChange={setSel} />
        <FormatSeg value={postType} onChange={setPostType} />
        <button type="button" className="btn" disabled={busy || !parsed || !parsed.items.length || !sel.length} onClick={submit}>
          {busy ? "Importando…" : `Importar e Agendar (${parsed?.items.length || 0})`}
        </button>
      </div>
    </div>
  );
}

// ---------- COMPARTILHAR ----------
type ShareLink = {
  link: string; caption: string; when: string;
  delSel: string; delExact: string;
  repubOn: boolean; repubInterval: number; repubTimes: number;
};
const newShareLink = (): ShareLink => ({
  link: "", caption: "", when: plusHour(), delSel: "", delExact: "",
  repubOn: false, repubInterval: 1440, repubTimes: 2,
});

function ShareTab({ pages, groups, accounts }: { pages: any[]; groups: any[]; accounts: any[] }) {
  const [timeZone, setTimeZone] = usePanelTimeZone();
  const [sel, setSel] = useState<number[]>([]);
  const [intervalSel, setIntervalSel] = useState("custom");
  const [customMin, setCustomMin] = useState(1);
  const [customSec, setCustomSec] = useState(0);
  const [links, setLinks] = useState<ShareLink[]>([newShareLink()]);
  const [msg, setMsg] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [busyMode, setBusyMode] = useState<"now" | "schedule" | null>(null);

  const valid = links.filter((l) => l.link.trim());
  const shareIntervalSeconds = intervalSel === "custom" ? customMin * 60 + customSec : Number(intervalSel);

  function patch(i: number, p: Partial<ShareLink>) {
    setLinks((ls) => ls.map((l, j) => (j === i ? { ...l, ...p } : l)));
  }

  async function submit(publishNow: boolean) {
    if (!publishNow && valid.some((l) => l.when && pastScheduleError(parsePanelDateTime(l.when, timeZone)))) {
      setMsg({ tipo: "erro", texto: "Esse horário já passou. Escolha um horário a partir de agora." });
      return;
    }
    setBusy(true); setBusyMode(publishNow ? "now" : "schedule"); setMsg(null);
    const nowIso = new Date().toISOString();
    const items = valid.map((l) => {
      let republish: any;
      if (l.repubOn && l.repubTimes > 0) {
        const offsetsMinutes: number[] = [];
        for (let k = 1; k <= l.repubTimes; k++) offsetsMinutes.push(l.repubInterval * k);
        republish = { offsetsMinutes, deleteOffsetsMinutes: offsetsMinutes.map(() => null) };
      }
      return {
        message: l.caption,
        link: l.link.trim(),
        mediaUrls: [],
        scheduledAt: publishNow ? nowIso : (l.when ? panelInputToIso(l.when, timeZone) ?? nowIso : nowIso),
        deleteAfter: buildDeleteAfter(l.delSel, l.delExact, timeZone),
        republish,
      };
    });
    const r = await api("/api/posts", { method: "POST", body: JSON.stringify({ pageIds: sel, postType: "feed", shareIntervalSeconds, publishNow: publishNow || undefined, items }) });
    setBusy(false); setBusyMode(null);
    if (r.ok) {
      if (publishNow) {
        const toast = publishNowToastText(r);
        if (toast) showToast(toast); else setMsg(publishNowMessage(r));
      } else showToast(scheduledToastText(r.created.length));
    }
    else setMsg({ tipo: "erro", texto: r.error || "Não foi possível salvar." });
  }

  return (
    <div>
      {msg && <div className={`alert ${msg.tipo}`}>{msg.texto}</div>}
      <p className="sub">Apenas Facebook</p>
      <div className="card agendar-card">
        <h2>Configurações Globais</h2>
        <PagePicker pages={pages} groups={groups} accounts={accounts} value={sel} onChange={setSel} />
        <label className="ag-label">FUSO HORÁRIO</label>
        <TimezoneSelect value={timeZone} onChange={setTimeZone} />
        <label className="ag-label ag-label-icon" style={{ marginTop: 12 }}><Timer size={14} color="#2dd4bf" aria-hidden /> INTERVALO ENTRE PÁGINAS</label>
        <IntervalChips value={shareIntervalSeconds} onChange={(sec) => { setIntervalSel("custom"); setCustomMin(Math.floor(sec / 60)); setCustomSec(sec % 60); }} />
      </div>
      {links.map((l, i) => (
        <div key={i} className="card agendar-card">
          <div className="row" style={{ justifyContent: "space-between" }}>
            <h2 style={{ margin: 0 }}>Link #{i + 1}</h2>
            {links.length > 1 && <button type="button" className="btn danger small" onClick={() => setLinks((ls) => ls.filter((_, j) => j !== i))}>Remover link</button>}
          </div>
          <label>LINK PARA COMPARTILHAR</label>
          <input value={l.link} onChange={(e) => patch(i, { link: e.target.value })} placeholder="Cole o link do post..." />
          <label>LEGENDA</label>
          <textarea rows={2} value={l.caption} onChange={(e) => patch(i, { caption: e.target.value })} placeholder="Escreva a legenda do compartilhamento..." />
          <label>DATA E HORA</label>
          <input type="datetime-local" value={l.when} onChange={(e) => patch(i, { when: e.target.value })} />
          <label>AGENDAR EXCLUSÃO</label>
          <select value={l.delSel} onChange={(e) => patch(i, { delSel: e.target.value })}>{DELETE_DAY_SELECT}</select>
          {l.delSel === "exata" && <input type="datetime-local" value={l.delExact} onChange={(e) => patch(i, { delExact: e.target.value })} />}
          <Toggle checked={l.repubOn} onChange={(v) => patch(i, { repubOn: v })} label="PUBLICAR DE NOVO" />
          {l.repubOn && (
            <div className="row">
              <div className="col">
                <label>Intervalo</label>
                <select value={l.repubInterval} onChange={(e) => patch(i, { repubInterval: Number(e.target.value) })}>
                  {INTERVAL_OPTIONS.map(([v, lab]) => <option key={v} value={v}>{lab}</option>)}
                </select>
              </div>
              <div className="col">
                <label>Vezes</label>
                <input type="number" min={1} max={20} value={l.repubTimes} onChange={(e) => patch(i, { repubTimes: Math.min(20, Math.max(1, Number(e.target.value) || 1)) })} />
              </div>
            </div>
          )}
        </div>
      ))}
      <div className="row">
        <button type="button" className="btn sec" onClick={() => setLinks((ls) => [...ls, newShareLink()])}>+ Adicionar Link</button>
        <button type="button" className="btn green ag-zap-btn" disabled={busy || !sel.length || !valid.length} onClick={() => submit(true)}>
          {busy ? (busyMode === "now" ? "Publicando…" : "Aguarde…") : <><Zap size={15} color="#facc15" fill="#fde047" aria-hidden /> Publicar Agora</>}
        </button>
        <button type="button" className="btn" disabled={busy || !sel.length || !valid.length} onClick={() => submit(false)}>
          {busy && busyMode === "schedule" ? "Agendando…" : `Agendar Todos (${valid.length})`}
        </button>
      </div>
    </div>
  );
}

// ---------- PÁGINA ----------
export default function Agendar() {
  return <Suspense fallback={<p>Carregando…</p>}><AgendarInner /></Suspense>;
}
function AgendarInner() {
  const searchParams = useSearchParams();
  const initialDate = searchParams.get("date");
  const [pages, setPages] = useState<any[]>([]);
  const [groups, setGroups] = useState<any[]>([]);
  const [accounts, setAccounts] = useState<any[]>([]);
  const [tab, setTab] = useState<"unico" | "lote" | "csv" | "compartilhar">("unico");
  const [templates, setTemplates] = useState<any[]>([]);
  const [showTemplates, setShowTemplates] = useState(false);
  const [applyTpl, setApplyTpl] = useState<{ message: string; firstComment: string; nonce: number } | null>(null);
  const [tplMsg, setTplMsg] = useState<any>(null);
  const singleState = useRef({ message: "", firstComment: "" });
  const onSingleState = useCallback((message: string, firstComment: string) => {
    singleState.current = { message, firstComment };
  }, []);

  useEffect(() => {
    api("/api/accounts").then((d) => { setPages(d.pages || []); setAccounts(d.accounts || []); });
    api("/api/groups").then((d) => setGroups(d.groups || []));
  }, []);

  async function openTemplates() {
    setTplMsg(null);
    const d = await api("/api/templates");
    setTemplates(d.templates || []);
    setShowTemplates(true);
  }

  async function saveTemplate() {
    const { message, firstComment } = singleState.current;
    if (!message && !firstComment) { setTplMsg({ tipo: "erro", texto: "Escreva a legenda (ou o 1º comentário) antes de salvar o modelo." }); setShowTemplates(true); return; }
    const name = prompt("Nome do modelo:");
    if (!name) return;
    const r = await api("/api/templates", { method: "POST", body: JSON.stringify({ name, message, firstComment }) });
    if (r.ok) { showToast("✅ Modelo salvo"); setTplMsg(null); const d = await api("/api/templates"); setTemplates(d.templates || []); setShowTemplates(true); }
    else { setTplMsg({ tipo: "erro", texto: r.error || "Não foi possível salvar o modelo." }); setShowTemplates(true); }
  }

  async function deleteTemplate(id: number) {
    await api("/api/templates", { method: "POST", body: JSON.stringify({ deleteId: id }) });
    const d = await api("/api/templates");
    setTemplates(d.templates || []);
  }

  return (
    <div className="agendar-page">
      <div className="ag-head">
        <h1>Agendar Post</h1>
        <div className="ag-head-btns">
          <button type="button" className="ag-model-btn" onClick={openTemplates}>Modelos</button>
          <button type="button" className="ag-model-btn" onClick={saveTemplate}>Salvar modelo</button>
        </div>
      </div>
      <div className="tabs">
        <button type="button" className={`tab${tab === "unico" ? " active" : ""}`} onClick={() => setTab("unico")}><span>Post<br />Único</span></button>
        <button type="button" className={`tab${tab === "lote" ? " active" : ""}`} onClick={() => setTab("lote")}><span>Em Lote</span></button>
        <button type="button" className={`tab${tab === "csv" ? " active" : ""}`} onClick={() => setTab("csv")}><ChartColorIcon size={14} /><span>Via<br />CSV</span></button>
        <button type="button" className={`tab${tab === "compartilhar" ? " active" : ""}`} onClick={() => setTab("compartilhar")}><Link2 size={14} color="#a78bfa" aria-hidden /><span>Compartilhar</span></button>
      </div>

      {tab === "unico" && <SinglePost pages={pages} groups={groups} accounts={accounts} applyTpl={applyTpl} onStateChange={onSingleState} initialDate={initialDate} />}
      {tab === "lote" && <BatchTab pages={pages} groups={groups} accounts={accounts} />}
      {tab === "csv" && <CsvTab pages={pages} groups={groups} accounts={accounts} />}
      {tab === "compartilhar" && <ShareTab pages={pages} groups={groups} accounts={accounts} />}

      {showTemplates && (
        <div className="modal-backdrop" onClick={() => setShowTemplates(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="row" style={{ justifyContent: "space-between" }}>
              <h2 style={{ margin: 0 }}>Modelos</h2>
              <button type="button" className="btn sec small" onClick={() => setShowTemplates(false)}>Fechar</button>
            </div>
            {tplMsg && <div className={`alert ${tplMsg.tipo}`} style={{ marginTop: 12 }}>{tplMsg.texto}</div>}
            {templates.length === 0 && <div className="empty" style={{ marginTop: 12 }}>Nenhum modelo salvo ainda. Escreva uma legenda e clique em “Salvar modelo”.</div>}
            {templates.map((t) => (
              <div key={t.id} className="batchitem" style={{ marginTop: 10 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <strong>{t.name}</strong>
                  <p style={{ margin: "4px 0", whiteSpace: "pre-wrap", color: "var(--muted)", fontSize: 13 }}>
                    {t.message ? (t.message.length > 120 ? t.message.slice(0, 120) + "…" : t.message) : "(sem legenda)"}
                  </p>
                  <div className="row">
                    <button
                      type="button" className="btn small"
                      onClick={() => { setApplyTpl({ message: t.message || "", firstComment: t.firstComment || "", nonce: Date.now() }); setTab("unico"); setShowTemplates(false); }}
                    >
                      Aplicar
                    </button>
                    <button type="button" className="btn danger small" onClick={() => deleteTemplate(t.id)}>Apagar</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
