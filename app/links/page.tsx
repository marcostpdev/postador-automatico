"use client";
import { useEffect, useState } from "react";
import { api } from "@/components/api";

export default function Links() {
  const [links, setLinks] = useState<any[]>([]);
  const [url, setUrl] = useState("");
  const [msg, setMsg] = useState<any>(null);
  async function load() { const d = await api("/api/links"); setLinks(d.links || []); }
  useEffect(() => { load(); }, []);
  async function create() {
    const r = await api("/api/links", { method: "POST", body: JSON.stringify({ url }) });
    if (r.ok) { setUrl(""); setMsg({ tipo: "ok", texto: "Link criado!" }); load(); }
    else setMsg({ tipo: "erro", texto: r.error });
  }
  const origin = typeof window !== "undefined" ? location.origin : "";
  return (
    <div>
      <h1>Encurtador de Links</h1>
      <p className="sub">Crie links curtos no seu próprio domínio e veja os cliques.</p>
      {msg && <div className={`alert ${msg.tipo}`}>{msg.texto}</div>}
      <div className="card">
        <label>URL longa</label>
        <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" />
        <button className="btn" disabled={!url} onClick={create}>Encurtar</button>
      </div>
      <div className="card">
        <h2>Seus links ({links.length})</h2>
        {links.length === 0 ? <div className="empty">Nenhum link criado.</div> :
          <table><thead><tr><th>Curto</th><th>Destino</th><th>Cliques</th><th></th></tr></thead>
            <tbody>{links.map((l: any) => (
              <tr key={l.id}>
                <td><a href={`/s/${l.code}`} target="_blank">{origin}/s/{l.code}</a></td>
                <td className="mono">{l.url}</td><td>{l.clicks}</td>
                <td><button className="btn small danger" onClick={async () => { await api("/api/links", { method: "POST", body: JSON.stringify({ deleteId: l.id }) }); load(); }}>Apagar</button></td>
              </tr>
            ))}</tbody></table>}
      </div>
    </div>
  );
}
