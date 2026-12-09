"use client";
import { useEffect, useState } from "react";
import { api } from "@/components/api";
import GradesModal from "@/components/GradesModal";

export default function Contas() {
  const [accounts, setAccounts] = useState<any[]>([]);
  const [pages, setPages] = useState<any[]>([]);
  const [name, setName] = useState("");
  const [token, setToken] = useState("");
  const [fbPageId, setFbPageId] = useState("");
  const [pageToken, setPageToken] = useState("");
  const [msg, setMsg] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [gradesPage, setGradesPage] = useState<any>(null);

  async function load() {
    const d = await api("/api/accounts");
    setAccounts(d.accounts || []); setPages(d.pages || []);
  }
  useEffect(() => { load(); }, []);

  async function importar() {
    setBusy(true); setMsg(null);
    const r = await api("/api/accounts/import", { method: "POST", body: JSON.stringify({ name, userToken: token }) });
    setBusy(false);
    if (r.ok) {
      setMsg({ tipo: "ok", texto: `${r.imported} Página(s) importada(s)!` + (r.warnings?.length ? " " + r.warnings.join(" ") : "") });
      setToken(""); load();
    } else {
      setMsg({ tipo: "erro", texto: r.error });
    }
  }

  async function manual() {
    setBusy(true); setMsg(null);
    const r = await api("/api/pages/manual", { method: "POST", body: JSON.stringify({ fbPageId, pageToken }) });
    setBusy(false);
    if (r.ok) { setMsg({ tipo: "ok", texto: `Página “${r.page.name}” conectada!` }); setFbPageId(""); setPageToken(""); load(); }
    else setMsg({ tipo: "erro", texto: r.error });
  }

  async function setAll(active: boolean) {
    await api("/api/pages", { method: "POST", body: JSON.stringify({ all: true, active }) });
    load();
  }
  async function setOne(p: any, active: boolean) {
    await api("/api/pages", { method: "POST", body: JSON.stringify({ id: p.id, active }) });
    load();
  }

  const shownPages = pages.filter(p => !search || (p.name || "").toLowerCase().includes(search.toLowerCase()));

  return (
    <div>
      <h1>Contas Conectadas</h1>
      <p className="sub">Conecte sua conta para importar todas as suas Páginas de uma vez, ou conecte uma Página manualmente. Antes, salve o App ID e a Chave secreta em <a href="/configuracoes">Configurações</a> (passo 1 do <a href="/guia">Guia</a>).</p>
      {msg && <div className={`alert ${msg.tipo}`}>{msg.texto}</div>}
      <div className="card">
        <h2>Importar Páginas da conta</h2>
        <label>Nome da conta (apelido)</label>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Minha conta principal" />
        <label>Token de usuário (do Graph API Explorer)</label>
        <textarea rows={3} value={token} onChange={(e) => setToken(e.target.value)} placeholder="Cole aqui o token gerado no Graph API Explorer" />
        <button className="btn" disabled={busy || !token} onClick={importar}>{busy ? "Importando…" : "Importar Páginas da conta"}</button>
      </div>
      <div className="card">
        <h2>Ou conectar uma Página manualmente</h2>
        <div className="row">
          <div className="col"><label>ID da Página</label><input value={fbPageId} onChange={(e) => setFbPageId(e.target.value)} /></div>
          <div className="col"><label>Token de acesso da Página</label><input value={pageToken} onChange={(e) => setPageToken(e.target.value)} /></div>
        </div>
        <button className="btn sec" disabled={busy || !fbPageId || !pageToken} onClick={manual}>Conectar Página</button>
      </div>

      <div className="row" style={{ marginBottom: 12 }}>
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar página ou perfil..." style={{ flex: 1, margin: 0 }} />
        <button className="btn sec small" onClick={() => setAll(true)}>Ativar Todas</button>
        <button className="btn sec small" onClick={() => setAll(false)}>Desativar Todas</button>
      </div>

      {accounts.map((a: any) => (
        <div key={a.id} className="card">
          <div className="row" style={{ justifyContent: "space-between" }}>
            <span><strong>Facebook — Conectado ✓</strong> · {a.name}</span>
            <button className="btn sec small" onClick={load}>Atualizar</button>
          </div>
        </div>
      ))}
      {accounts.length === 0 && pages.length > 0 && (
        <div className="card">
          <div className="row" style={{ justifyContent: "space-between" }}>
            <span><strong>Facebook — Conectado ✓</strong></span>
            <button className="btn sec small" onClick={load}>Atualizar</button>
          </div>
        </div>
      )}

      <div className="card">
        <h2>Contas ({accounts.length}) · Páginas ({pages.length})</h2>
        {shownPages.length === 0 ? <div className="empty">Nenhuma conta conectada ainda.</div> : (
          <table><thead><tr><th>Página</th><th>Categoria</th><th>ID</th><th>Status</th><th>Ações</th></tr></thead>
            <tbody>{shownPages.map((p: any) => (
              <tr key={p.id}>
                <td>{p.name}</td><td>{p.category || "—"}</td><td className="mono">{p.fbPageId}</td>
                <td><span className={`badge ${p.active ? "publicado" : "falha"}`}>{p.active ? "Ativa" : "Inativa"}</span></td>
                <td><div className="row">
                  <button className="btn small sec" onClick={() => setGradesPage(p)}>Horários</button>
                  {p.active
                    ? <button className="btn small sec" onClick={() => setOne(p, false)}>Desativar</button>
                    : <button className="btn small" onClick={() => setOne(p, true)}>Ativar</button>}
                </div></td>
              </tr>
            ))}</tbody></table>
        )}
      </div>
      {gradesPage && <GradesModal page={gradesPage} onClose={() => setGradesPage(null)} />}
    </div>
  );
}
