"use client";
import { useEffect, useState } from "react";
import { api } from "@/components/api";

export default function Paginas() {
  const [pages, setPages] = useState<any[]>([]);
  const [groups, setGroups] = useState<any[]>([]);
  const [name, setName] = useState("");
  const [sel, setSel] = useState<number[]>([]);
  const [msg, setMsg] = useState("");

  async function load() {
    const a = await api("/api/accounts"); setPages(a.pages || []);
    const g = await api("/api/groups"); setGroups(g.groups || []);
  }
  useEffect(() => { load(); }, []);
  function toggle(id: number) { setSel((s) => s.includes(id) ? s.filter((x) => x !== id) : [...s, id]); }

  async function create() {
    const r = await api("/api/groups", { method: "POST", body: JSON.stringify({ name, pageIds: sel }) });
    if (r.ok) { setMsg("Conjunto criado!"); setName(""); setSel([]); load(); } else setMsg(r.error || "Erro.");
  }
  async function del(id: number) {
    if (!confirm("Apagar este conjunto? (as Páginas não são apagadas)")) return;
    await api("/api/groups", { method: "POST", body: JSON.stringify({ deleteId: id }) }); load();
  }

  return (
    <div>
      <h1>Páginas e Conjuntos</h1>
      <p className="sub">Conjuntos são grupos de Páginas para agendar o mesmo post em várias de uma vez (como os conjuntos CC1/CC2).</p>
      {msg && <div className="alert ok">{msg}</div>}
      <div className="card">
        <h2>Suas Páginas ({pages.length})</h2>
        {pages.length === 0 ? <div className="empty">Nenhuma Página conectada ainda.</div> : (
          <table><thead><tr><th>Página</th><th>Categoria</th><th>ID</th></tr></thead>
            <tbody>{pages.map((p: any) => <tr key={p.id}><td>{p.name}</td><td>{p.category || "—"}</td><td className="mono">{p.fbPageId}</td></tr>)}</tbody></table>
        )}
      </div>
      <div className="card">
        <h2>Novo conjunto</h2>
        <label>Nome do conjunto</label>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: CC1" />
        {pages.map((p: any) => (
          <label key={p.id} className="check"><input type="checkbox" checked={sel.includes(p.id)} onChange={() => toggle(p.id)} /> {p.name}</label>
        ))}
        <button className="btn" disabled={!name || !sel.length} onClick={create} style={{ marginTop: 8 }}>Criar conjunto</button>
      </div>
      <div className="card">
        <h2>Conjuntos ({groups.length})</h2>
        {groups.length === 0 ? <div className="empty">Nenhum conjunto criado.</div> :
          groups.map((g: any) => (
            <div key={g.id} className="row" style={{ justifyContent: "space-between", borderBottom: "1px solid var(--border)", padding: "8px 0" }}>
              <span><strong>{g.name}</strong> · {g.pageIds.length} página(s)</span>
              <button className="btn small danger" onClick={() => del(g.id)}>Apagar</button>
            </div>
          ))}
      </div>
    </div>
  );
}
