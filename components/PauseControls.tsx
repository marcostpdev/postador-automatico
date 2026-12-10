"use client";
import { useEffect, useState } from "react";
import { api } from "@/components/api";

// Controle da pausa global das publicações: com a pausa ligada, o robô
// não publica posts novos (nem os vencidos) e o "Publicar Agora" também
// segura — tudo fica na fila até retomar. Ao retomar, os posts vencidos
// podem ser reagendados para começarem a partir daquele momento, mantendo
// os intervalos e a ordem.
export default function PauseControls() {
  const [paused, setPaused] = useState<boolean | null>(null);
  const [overdue, setOverdue] = useState(0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function load() {
    const d = await api("/api/settings");
    if (d && typeof d.publicationsPaused === "boolean") setPaused(d.publicationsPaused);
    if (d && typeof d.overdueCount === "number") setOverdue(d.overdueCount);
  }
  useEffect(() => { load(); }, []);

  async function toggle() {
    if (paused === null) return;
    setBusy(true); setMsg("");
    const next = !paused;
    const r = await api("/api/settings", { method: "POST", body: JSON.stringify({ publicationsPaused: next }) });
    setBusy(false);
    if (r.ok) {
      setPaused(next);
      setMsg(next
        ? "Publicações pausadas. O robô não vai postar até você retomar."
        : "Publicações retomadas. O robô volta a publicar os posts vencidos.");
      load();
    } else {
      setMsg(r.error || "Não foi possível mudar a pausa agora.");
    }
  }

  async function reschedule() {
    setBusy(true); setMsg("");
    const r = await api("/api/posts/reschedule", { method: "POST" });
    setBusy(false);
    if (r.ok) {
      setMsg(r.rescheduled > 0
        ? `${r.rescheduled} post(s) reagendado(s) para começarem a partir de agora, mantendo os intervalos e a ordem.`
        : "Nenhum post vencido na fila para reagendar.");
      load();
    } else {
      setMsg(r.error || "Não foi possível reagendar agora.");
    }
  }

  if (paused === null) return null;

  return (
    <div
      className="card"
      style={paused
        ? { borderColor: "#f59e0b", background: "rgba(245,158,11,.10)" }
        : undefined}
    >
      <h2 style={{ marginTop: 0 }}>{paused ? "⏸ Publicações pausadas" : "Publicações"}</h2>
      <p style={{ color: "var(--muted)" }}>
        {paused
          ? "O postador está pausado: o robô NÃO vai publicar nenhum post, nem os que já venceram. Eles ficam guardados na fila até você retomar."
          : "O postador está ativo: o robô publica os posts assim que chega o horário de cada um. Se precisar segurar tudo (por exemplo, enquanto resolve algum problema), pause as publicações."}
      </p>
      <button
        className="btn"
        disabled={busy}
        onClick={toggle}
        style={paused
          ? { background: "#625fff", borderColor: "#625fff" }
          : { background: "#f59e0b", borderColor: "#f59e0b", color: "#1c1005" }}
      >
        {busy ? "Aguarde…" : paused ? "▶ Retomar publicações" : "⏸ Pausar publicações"}
      </button>
      {overdue > 0 && (
        <div style={{ marginTop: 14 }}>
          <p style={{ color: "var(--muted)", margin: "0 0 8px" }}>
            {overdue} post(s) vencido(s) na fila (o horário já passou). Ao retomar, o robô
            publicaria todos de uma vez — ou você pode reagendá-los para começarem
            a partir de agora, mantendo os intervalos e a ordem entre eles.
          </p>
          <button className="btn sec" disabled={busy} onClick={reschedule}>
            Reagendar vencidos a partir de agora
          </button>
        </div>
      )}
      {msg && <p style={{ marginTop: 10 }}>{msg}</p>}
    </div>
  );
}
