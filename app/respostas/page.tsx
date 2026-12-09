"use client";
import { useEffect, useState } from "react";
import { api } from "@/components/api";

export default function Respostas() {
  const [rules, setRules] = useState<any[]>([]);
  const [pages, setPages] = useState<any[]>([]);
  const [keyword, setKeyword] = useState("");
  const [reply, setReply] = useState("");
  const [pageId, setPageId] = useState("");
  const [msg, setMsg] = useState("");

  async function load() {
    const r = await api("/api/rules"); setRules(r.rules || []);
    const a = await api("/api/accounts"); setPages(a.pages || []);
  }
  useEffect(() => { load(); }, []);

  async function create() {
    const r = await api("/api/rules", { method: "POST", body: JSON.stringify({ keyword, reply, pageId: pageId ? Number(pageId) : undefined }) });
    if (r.ok) { setKeyword(""); setReply(""); setMsg("Regra criada!"); load(); } else setMsg(r.error);
  }

  return (
    <div>
      <h1>Central de Respostas</h1>
      <p className="sub">Regras por palavra-chave: quando uma mensagem/conversa contém a palavra, a resposta é a sugerida para envio. (Versão simplificada: as regras ficam salvas e são listadas aqui; o envio automático por DM depende das permissões de mensagens do seu app na Meta.)</p>
      {msg && <div className="alert ok">{msg}</div>}
      <div className="card">
        <h2>Nova regra</h2>
        <div className="row">
          <div className="col"><label>Palavra-chave</label><input value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="Ex.: preço" /></div>
          <div className="col"><label>Página (vazio = todas)</label>
            <select value={pageId} onChange={(e) => setPageId(e.target.value)}>
              <option value="">Todas as Páginas</option>
              {pages.map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select></div>
        </div>
        <label>Resposta</label>
        <textarea rows={2} value={reply} onChange={(e) => setReply(e.target.value)} />
        <button className="btn" disabled={!keyword || !reply} onClick={create}>Criar regra</button>
      </div>
      <div className="card">
        <h2>Regras ({rules.length})</h2>
        {rules.length === 0 ? <div className="empty">Nenhuma regra criada.</div> :
          rules.map((r: any) => (
            <div key={r.id} className="row" style={{ justifyContent: "space-between", borderBottom: "1px solid var(--border)", padding: "8px 0" }}>
              <span>“<strong>{r.keyword}</strong>” → {r.reply} {r.active ? "" : "(pausada)"}</span>
              <span className="row">
                <button className="btn small sec" onClick={async () => { await api("/api/rules", { method: "POST", body: JSON.stringify({ id: r.id, toggle: !r.active }) }); load(); }}>{r.active ? "Pausar" : "Ativar"}</button>
                <button className="btn small danger" onClick={async () => { await api("/api/rules", { method: "POST", body: JSON.stringify({ deleteId: r.id }) }); load(); }}>Apagar</button>
              </span>
            </div>
          ))}
      </div>
    </div>
  );
}
