"use client";
import { useEffect, useState } from "react";
import { api } from "@/components/api";

export default function Calendario() {
  const [posts, setPosts] = useState<any[]>([]);
  const [cursor, setCursor] = useState(() => { const d = new Date(); d.setDate(1); return d; });
  useEffect(() => { api("/api/posts").then((d) => setPosts(d.posts || [])); }, []);

  const year = cursor.getFullYear(), month = cursor.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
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
        <button className="btn sec small" onClick={() => setCursor(new Date(year, month - 1, 1))}>← Mês anterior</button>
        <strong style={{ textTransform: "capitalize" }}>{cursor.toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}</strong>
        <button className="btn sec small" onClick={() => setCursor(new Date(year, month + 1, 1))}>Próximo mês →</button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 8 }}>
        {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((d) => <div key={d} style={{ color: "var(--muted)", fontSize: 12, textAlign: "center" }}>{d}</div>)}
        {cells.map((day, i) => (
          <div key={i} className="card" style={{ minHeight: 92, padding: 8, marginBottom: 0, opacity: day ? 1 : 0.25 }}>
            {day && <><div style={{ fontWeight: 700, fontSize: 13 }}>{day}</div>
              {(byDay.get(day) || []).map((p: any) => (
                <div key={p.id} style={{ fontSize: 11, marginTop: 4, color: p.status === "falha" ? "var(--erro)" : "var(--accent)" }}>
                  {new Date(p.scheduledAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })} · {p.pageName}
                </div>
              ))}</>}
          </div>
        ))}
      </div>
    </div>
  );
}
