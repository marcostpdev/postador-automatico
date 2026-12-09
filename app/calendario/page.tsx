"use client";
import { useEffect, useState } from "react";
import { api } from "@/components/api";

function isImage(u: string) { return /\.(jpe?g|png|gif|webp)(\?|$)/i.test(u || ""); }
const pad = (n: number) => String(n).padStart(2, "0");

export default function Calendario() {
  const [posts, setPosts] = useState<any[]>([]);
  const [cursor, setCursor] = useState(() => { const d = new Date(); d.setDate(1); return d; });
  useEffect(() => { api("/api/posts").then((d) => setPosts(d.posts || [])); }, []);

  const year = cursor.getFullYear(), month = cursor.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = new Date();
  const isToday = (day: number) => today.getFullYear() === year && today.getMonth() === month && today.getDate() === day;
  const byDay = new Map<number, any[]>();
  for (const p of posts) {
    const d = new Date(p.scheduledAt);
    if (d.getFullYear() === year && d.getMonth() === month) {
      const arr = byDay.get(d.getDate()) || []; arr.push(p); byDay.set(d.getDate(), arr);
    }
  }
  const cells: (number | null)[] = [...Array(firstDay).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  return (
    <div>
      <h1>Calendário</h1>
      <p className="sub">Seus posts no mês.</p>
      <div className="row" style={{ marginBottom: 12 }}>
        <button className="btn sec small" onClick={() => setCursor(new Date(year, month - 1, 1))}>‹</button>
        <strong style={{ textTransform: "capitalize" }}>{cursor.toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}</strong>
        <button className="btn sec small" onClick={() => setCursor(new Date(year, month + 1, 1))}>›</button>
        <button className="btn sec small" onClick={() => { const d = new Date(); d.setDate(1); setCursor(d); }}>Hoje</button>
        <a className="btn small" href="/agendar">+ Agendar</a>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 8 }}>
        {["DOM", "SEG", "TER", "QUA", "QUI", "SEX", "SÁB"].map((d) => <div key={d} style={{ color: "var(--muted)", fontSize: 12, textAlign: "center", fontWeight: 700 }}>{d}</div>)}
        {cells.map((day, i) => (
          <div key={i} className="card" style={{ minHeight: 92, padding: 8, marginBottom: 0, opacity: day ? 1 : 0.25, position: "relative" }}>
            {day && <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                {isToday(day)
                  ? <span className="todaydot">{day}</span>
                  : <span style={{ fontWeight: 700, fontSize: 13 }}>{day}</span>}
                <a href={`/agendar?date=${year}-${pad(month + 1)}-${pad(day)}`} className="btn small sec" style={{ padding: "2px 8px", textDecoration: "none" }} title="Agendar neste dia">+</a>
              </div>
              {(byDay.get(day) || []).map((p: any) => (
                <a key={p.id} href="/fila" style={{ display: "block", fontSize: 11, marginTop: 4, color: p.status === "falha" ? "var(--erro)" : "var(--accent)", textDecoration: "none" }}>
                  {p.mediaUrls?.[0] && isImage(p.mediaUrls[0]) && <img src={p.mediaUrls[0]} alt="" style={{ width: "100%", height: 36, objectFit: "cover", borderRadius: 6, display: "block", marginBottom: 2 }} />}
                  {new Date(p.scheduledAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })} · {(p.message || p.pageName || "").slice(0, 28)}
                </a>
              ))}
            </>}
          </div>
        ))}
      </div>
    </div>
  );
}
