"use client";
import { useEffect, useState } from "react";
import { api } from "@/components/api";

export default function Insights() {
  const [rows, setRows] = useState<any[] | null>(null);
  const [erro, setErro] = useState("");
  async function load() {
    setErro("");
    const d = await api("/api/insights");
    if (d.ok) setRows(d.insights); else setErro(d.error || "Erro ao carregar.");
  }
  useEffect(() => { load(); }, []);
  return (
    <div>
      <h1>Insights</h1>
      <p className="sub">Números básicos das suas Páginas, direto da Meta.</p>
      {erro && <div className="alert erro">{erro}</div>}
      {!rows ? <p>Carregando…</p> : rows.length === 0 ? <div className="empty">Nenhuma Página conectada ainda.</div> :
        rows.map((r: any) => (
          <div key={r.pageId} className="card">
            <h2>{r.name}</h2>
            {r.error ? <div className="alert erro">{r.error}</div> : (
              <div className="grid">
                <div><div className="stat">{r.fanCount ?? "—"}</div><div className="statlabel">Curtidas da Página</div></div>
                <div><div className="stat">{r.followersCount ?? "—"}</div><div className="statlabel">Seguidores</div></div>
                <div><div className="stat">{r.metrics?.page_impressions_unique ?? "—"}</div><div className="statlabel">Alcance (dia)</div></div>
                <div><div className="stat">{r.metrics?.page_post_engagements ?? "—"}</div><div className="statlabel">Engajamento (dia)</div></div>
              </div>
            )}
          </div>
        ))}
    </div>
  );
}
