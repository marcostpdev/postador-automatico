"use client";
import { useEffect, useState } from "react";
import { api } from "@/components/api";

export default function Contas() {
  const [accounts, setAccounts] = useState<any[]>([]);
  const [pages, setPages] = useState<any[]>([]);
  const [name, setName] = useState("");
  const [token, setToken] = useState("");
  const [fbPageId, setFbPageId] = useState("");
  const [pageToken, setPageToken] = useState("");
  const [msg, setMsg] = useState<any>(null);
  const [busy, setBusy] = useState(false);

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
      // Em caso de erro, o token PERMANECE no campo para corrigir e tentar de novo.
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
      <div className="card">
        <h2>Contas ({accounts.length}) · Páginas ({pages.length})</h2>
        {pages.length === 0 ? <div className="empty">Nenhuma conta conectada ainda.</div> : (
          <table><thead><tr><th>Página</th><th>Categoria</th><th>ID</th><th>Status</th></tr></thead>
            <tbody>{pages.map((p: any) => (
              <tr key={p.id}><td>{p.name}</td><td>{p.category || "—"}</td><td className="mono">{p.fbPageId}</td><td>{p.active ? "Ativa" : "Inativa"}</td></tr>
            ))}</tbody></table>
        )}
      </div>
    </div>
  );
}
