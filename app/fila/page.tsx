"use client";
import { useEffect, useState } from "react";
import { api, fmtDate } from "@/components/api";

export default function Fila() {
  const [posts, setPosts] = useState<any[]>([]);
  const [filter, setFilter] = useState("todos");
  const [sel, setSel] = useState<number[]>([]);
  const [msg, setMsg] = useState("");

  async function load() { const d = await api("/api/posts"); setPosts(d.posts || []); }
  useEffect(() => { load(); }, []);

  const shown = posts.filter((p) => filter === "todos" || p.status === filter);
  function toggle(id: number) { setSel((s) => s.includes(id) ? s.filter((x) => x !== id) : [...s, id]); }

  async function bulkDelete() {
    if (!confirm(`Apagar ${sel.length} post(s)?`)) return;
    await api("/api/posts/bulk-delete", { method: "POST", body: JSON.stringify({ ids: sel }) });
    setSel([]); load();
  }
  async function reschedule(p: any) {
    const nova = prompt("Nova data e hora (AAAA-MM-DDTHH:MM):", new Date(p.scheduledAt).toISOString().slice(0, 16));
    if (!nova) return;
    await api(`/api/posts/${p.id}`, { method: "PATCH", body: JSON.stringify({ scheduledAt: nova }) });
    load();
  }
  async function runRobot() {
    setMsg("Rodando o robô…");
    const r = await api("/api/robot/run", { method: "POST" });
    setMsg(r.ok ? `Robô: ${r.published} publicado(s), ${r.failed} falha(s).` : `Erro: ${r.error}`);
    load();
  }

  return (
    <div>
      <h1>Fila de Posts</h1>
      <p className="sub">Agendados, publicados e falhas. O robô publica os vencidos a cada 5 minutos.</p>
      {msg && <div className="alert aviso">{msg}</div>}
      <div className="row" style={{ marginBottom: 14 }}>
        {["todos", "agendado", "publicado", "falha"].map((f) => (
          <button key={f} className={`btn small ${filter === f ? "" : "sec"}`} onClick={() => setFilter(f)}>{f}</button>
        ))}
        <button className="btn small sec" onClick={runRobot}>Rodar robô agora</button>
        {sel.length > 0 && <button className="btn small danger" onClick={bulkDelete}>Apagar {sel.length} selecionado(s)</button>}
      </div>
      {shown.length === 0 ? <div className="empty">Nada por aqui neste filtro.</div> : (
        <div className="card"><table>
          <thead><tr><th></th><th>Quando</th><th>Página</th><th>Texto</th><th>Status</th><th></th></tr></thead>
          <tbody>{shown.map((p: any) => (
            <tr key={p.id}>
              <td><input type="checkbox" checked={sel.includes(p.id)} onChange={() => toggle(p.id)} /></td>
              <td>{fmtDate(p.scheduledAt)}</td><td>{p.pageName}</td>
              <td>{(p.message || "").slice(0, 70) || "(mídia/link)"}{p.error && <div style={{ color: "var(--erro)" }}>{p.error}</div>}</td>
              <td><span className={`badge ${p.status}`}>{p.status}</span></td>
              <td className="row">
                {p.status !== "publicado" && <button className="btn small sec" onClick={() => reschedule(p)}>Reagendar</button>}
                <button className="btn small danger" onClick={async () => { if (confirm("Apagar este post?")) { await api(`/api/posts/${p.id}`, { method: "DELETE" }); load(); } }}>Apagar</button>
              </td>
            </tr>
          ))}</tbody></table></div>
      )}
    </div>
  );
}
