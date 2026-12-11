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
  useEffect(() => {
    load();
    // Retorno do login com o Facebook: a rota de callback volta para cá com
    // oauth_ok (nº de Páginas) ou oauth_erro (mensagem amigável).
    const qs = new URLSearchParams(window.location.search);
    const ok = qs.get("oauth_ok");
    const erro = qs.get("oauth_erro");
    if (ok) setMsg({ tipo: "ok", texto: `Conta conectada pelo Facebook! ${ok} Página(s) importada(s).` });
    if (erro) setMsg({ tipo: "erro", texto: erro });
    if (ok || erro) window.history.replaceState({}, "", window.location.pathname);
  }, []);

  async function removerConta(a: any) {
    const dela = pages.filter((p) => p.accountId === a.id).length;
    if (!window.confirm(`Remover a conta “${a.name}”${dela ? ` e as ${dela} Página(s) dela` : ""} deste painel? Os posts já publicados no Facebook NÃO serão apagados.`)) return;
    setBusy(true); setMsg(null);
    const r = await api("/api/accounts/remove", { method: "POST", body: JSON.stringify({ accountId: a.id }) });
    setBusy(false);
    if (r.ok) { setMsg({ tipo: "ok", texto: `Conta “${a.name}” removida (${r.removedPages} Página(s) desconectada(s)).` }); load(); }
    else setMsg({ tipo: "erro", texto: r.error });
  }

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
      <p className="sub">Conecte quantos perfis do Facebook quiser — sem limite. Cada perfil entra como uma conta separada, com as Páginas dele. Antes, salve o App ID e a Chave secreta em <a href="/configuracoes">Configurações</a> (passo 1 do <a href="/configuracoes?aba=guia">Guia</a>).</p>
      {msg && <div className={`alert ${msg.tipo}`}>{msg.texto}</div>}
      <div className="card">
        <h2>Adicionar conta</h2>
        <p>Entre com um perfil do Facebook e aceite as permissões: as Páginas daquele perfil são importadas automaticamente, sem colar token. Dá para conectar vários perfis — o seu perfil principal pode ficar parado enquanto outro perfil publica.</p>
        <a className="btn" href="/api/accounts/oauth/start">{accounts.length ? "Adicionar outra conta com Facebook" : "Adicionar conta com Facebook"}</a>
        <p style={{ color: "var(--muted)", fontSize: 13, margin: "12px 0 0" }}>O acesso de cada perfil dura cerca de 60 dias. Quando expirar, é só conectar o perfil de novo pelo botão acima — as Páginas e a fila não se perdem.</p>
      </div>
      <div className="card">
        <h2>Importar Páginas da conta (com token)</h2>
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

      {accounts.map((a: any) => {
        const dela = pages.filter((p) => p.accountId === a.id);
        return (
          <div key={a.id} className="card">
            <div className="row" style={{ justifyContent: "space-between" }}>
              <span className="row" style={{ gap: 10 }}>
                {a.fbPictureUrl
                  ? <img src={a.fbPictureUrl} alt="" style={{ width: 40, height: 40, borderRadius: "50%", objectFit: "cover" }} />
                  : <span className="avatarini">{(a.name || "?").trim().charAt(0).toUpperCase()}</span>}
                <span>
                  <strong>{a.name}</strong>
                  <br />
                  <span className="badge publicado">Facebook — Conectado ✓</span>{" "}
                  <span className="sub" style={{ margin: 0 }}>{dela.length} Página(s)</span>
                  {(a.tokenNeverExpires || a.tokenExpiresAt) && (
                    <>
                      <br />
                      <span className="sub" style={{ margin: 0, color: a.tokenExpiryStatus === "expirado" ? "#dc2626" : a.tokenExpiryStatus === "aviso" ? "#d97706" : undefined, fontWeight: a.tokenExpiryStatus === "expirado" || a.tokenExpiryStatus === "aviso" ? 700 : undefined }}>
                        {a.tokenNeverExpires
                          ? "Acesso sem data de expiração"
                          : a.tokenExpiryStatus === "expirado"
                            ? `Acesso expirado em ${new Date(a.tokenExpiresAt).toLocaleDateString("pt-BR")} — conecte o perfil de novo`
                            : `Acesso válido até ${new Date(a.tokenExpiresAt).toLocaleDateString("pt-BR")} (${a.tokenDaysLeft} ${a.tokenDaysLeft === 1 ? "dia restante" : "dias restantes"})`}
                      </span>
                    </>
                  )}
                </span>
              </span>
              <span className="row">
                <button className="btn sec small" onClick={load}>Atualizar</button>
                <button className="btn danger small" disabled={busy} onClick={() => removerConta(a)}>Remover conta</button>
              </span>
            </div>
            {dela.length > 0 && (
              <div style={{ marginTop: 8 }}>
                {dela.map((p) => (
                  <span key={p.id} className="badge sec" style={{ marginRight: 6, background: "var(--card2)", color: "var(--text)", border: "1px solid var(--border)" }}>
                    {p.name}{p.active ? "" : " (inativa)"}
                  </span>
                ))}
              </div>
            )}
          </div>
        );
      })}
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
