"use client";
import { useEffect, useState } from "react";
import { api } from "@/components/api";
import FacebookIcon from "@/components/FacebookIcon";

export default function Paginas() {
  const [pages, setPages] = useState<any[]>([]);
  const [groups, setGroups] = useState<any[]>([]);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [msg, setMsg] = useState("");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<any>(null);
  const [editSel, setEditSel] = useState<number[]>([]);
  const [editName, setEditName] = useState("");

  async function load() {
    const a = await api("/api/accounts"); setPages(a.pages || []);
    const g = await api("/api/groups"); setGroups(g.groups || []);
    return g.groups || [];
  }
  useEffect(() => { load(); }, []);

  async function create() {
    if (!name.trim()) return;
    const r = await api("/api/groups", { method: "POST", body: JSON.stringify({ name, pageIds: [] }) });
    if (r.ok) {
      setMsg("Conjunto criado! Selecione as páginas dele.");
      setCreating(false);
      const gs = await load();
      const g = r.group || gs.find((x: any) => x.name === name);
      setName("");
      if (g) openEditor(g, gs);
    } else setMsg(r.error || "Erro.");
  }
  function openEditor(g: any, list?: any[]) {
    const fresh = (list || groups).find((x: any) => x.id === g.id) || g;
    setEditing(fresh); setEditSel(fresh.pageIds || []); setEditName(fresh.name || "");
  }
  async function saveEditor() {
    if (!editing) return;
    await api("/api/groups", { method: "POST", body: JSON.stringify({ id: editing.id, pageIds: editSel, name: editName }) });
    setEditing(null); load();
  }
  async function del(id: number) {
    if (!confirm("Apagar este conjunto? (as Páginas não são apagadas)")) return;
    await api("/api/groups", { method: "POST", body: JSON.stringify({ deleteId: id }) }); load();
  }
  function toggleEdit(id: number) { setEditSel(s => s.includes(id) ? s.filter(x => x !== id) : [...s, id]); }

  const shown = pages.filter(p => !search || (p.name || "").toLowerCase().includes(search.toLowerCase()));
  const pageName = (id: number) => pages.find(p => p.id === id)?.name || `#${id}`;

  return (
    <div>
      <h1>Páginas</h1>
      <p className="sub">{pages.length} páginas • {groups.length} conjuntos</p>
      {msg && <div className="alert ok">{msg}</div>}
      {!creating ? (
        <button className="btn" onClick={() => setCreating(true)} style={{ marginBottom: 16 }}>+ Novo conjunto</button>
      ) : (
        <div className="card">
          <div className="row">
            <input value={name} onChange={e => setName(e.target.value)} placeholder="Ex: Política, Entretenimento, Clientes SP..." style={{ flex: 1, margin: 0 }} />
            <button className="btn" disabled={!name.trim()} onClick={create}>Criar</button>
            <button className="btn sec" onClick={() => { setCreating(false); setName(""); }}>Cancelar</button>
          </div>
        </div>
      )}

      <div className="grid" style={{ marginBottom: 16 }}>
        {groups.map((g: any) => (
          <div key={g.id} className="card" style={{ marginBottom: 0 }}>
            <div className="row" style={{ justifyContent: "space-between" }}>
              <strong>{g.name}</strong>
              <button className="btn small danger" onClick={() => del(g.id)} title="Apagar conjunto">🗑</button>
            </div>
            <p style={{ color: "var(--muted)", fontSize: 13, margin: "6px 0" }}>— Em ordem · {g.pageIds.length} pág.</p>
            <p style={{ fontSize: 13, margin: "6px 0" }}>{g.pageIds.slice(0, 5).map(pageName).join(", ")}{g.pageIds.length > 5 ? "…" : ""}</p>
            <button className="btn small sec" onClick={() => openEditor(g)}>Editar páginas</button>
          </div>
        ))}
      </div>
      {groups.length === 0 && <div className="empty" style={{ marginBottom: 16 }}>Nenhum conjunto criado.</div>}

      <div className="card">
        <h2>TODAS AS PÁGINAS</h2>
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Pesquisar..." />
        {shown.length === 0 ? <div className="empty">Nenhuma Página conectada ainda.</div> : (
          shown.map((p: any) => (
            <div key={p.id} className="row" style={{ borderBottom: "1px solid var(--border)", padding: "8px 0" }}>
              <FacebookIcon size={36} />
              <span style={{ flex: 1 }}><strong>{p.name}</strong><br /><span style={{ color: "var(--muted)", fontSize: 13 }}>Facebook</span></span>
              <a href={`https://facebook.com/${p.fbPageId}`} target="_blank" rel="noreferrer">Ver página</a>
            </div>
          ))
        )}
      </div>

      {editing && (
        <div className="modal-backdrop" onClick={() => setEditing(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <h2 style={{ marginTop: 0 }}>Editar páginas — {editing.name}</h2>
            <label>Nome do conjunto</label>
            <input value={editName} onChange={e => setEditName(e.target.value)} />
            {pages.map((p: any) => (
              <label key={p.id} className="check"><input type="checkbox" checked={editSel.includes(p.id)} onChange={() => toggleEdit(p.id)} /> {p.name}</label>
            ))}
            <div className="row" style={{ marginTop: 12 }}>
              <button className="btn" onClick={saveEditor}>Salvar</button>
              <button className="btn sec" onClick={() => setEditing(null)}>Cancelar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
