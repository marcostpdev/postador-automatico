"use client";
import { useEffect, useState } from "react";
import { api } from "@/components/api";

export default function Bio() {
  const [links, setLinks] = useState<any[]>([]);
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  async function load() { const d = await api("/api/bio"); setLinks(d.links || []); }
  useEffect(() => { load(); }, []);
  async function create() {
    const r = await api("/api/bio", { method: "POST", body: JSON.stringify({ title, url, position: links.length }) });
    if (r.ok) { setTitle(""); setUrl(""); load(); }
  }
  const origin = typeof window !== "undefined" ? location.origin : "";
  return (
    <div>
      <h1>Link na Bio</h1>
      <p className="sub">Sua página pública de links: <a href="/minhabio" target="_blank">{origin}/minhabio</a>. Título e descrição do perfil ficam em Configurações.</p>
      <div className="card">
        <h2>Novo link</h2>
        <div className="row">
          <div className="col"><label>Título</label><input value={title} onChange={(e) => setTitle(e.target.value)} /></div>
          <div className="col"><label>URL</label><input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" /></div>
        </div>
        <button className="btn" disabled={!title || !url} onClick={create}>Adicionar</button>
      </div>
      <div className="card">
        <h2>Links ({links.length})</h2>
        {links.length === 0 ? <div className="empty">Nenhum link ainda.</div> :
          links.map((l: any) => (
            <div key={l.id} className="row" style={{ justifyContent: "space-between", borderBottom: "1px solid var(--border)", padding: "8px 0" }}>
              <span><strong>{l.title}</strong> · <span className="mono">{l.url}</span> {l.active ? "" : "(oculto)"}</span>
              <span className="row">
                <button className="btn small sec" onClick={async () => { await api("/api/bio", { method: "POST", body: JSON.stringify({ id: l.id, toggle: !l.active }) }); load(); }}>{l.active ? "Ocultar" : "Mostrar"}</button>
                <button className="btn small danger" onClick={async () => { await api("/api/bio", { method: "POST", body: JSON.stringify({ deleteId: l.id }) }); load(); }}>Apagar</button>
              </span>
            </div>
          ))}
      </div>
    </div>
  );
}
