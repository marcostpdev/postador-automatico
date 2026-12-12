"use client";
import { useEffect, useMemo, useState } from "react";
import { api, fmtDate } from "@/components/api";
import FacebookIcon from "@/components/FacebookIcon";
import PauseControls from "@/components/PauseControls";
import { facebookPostUrl } from "@/lib/text";
import { panelInputToIso, parsePanelDateTime, pastScheduleError, toPanelInputValue } from "@/lib/datetime";
import TimezoneSelect, { storedPanelTimeZone, usePanelTimeZone } from "@/components/TimezoneSelect";
import { showToast } from "@/components/Toast";

type Lote = { key: string; posts: any[]; first: any };

function isImage(u: string) { return /\.(jpe?g|png|gif|webp)(\?|$)/i.test(u || ""); }
function statusLabel(s: string) {
  return s === "agendado" ? "Agendado" : s === "publicado" ? "Publicado" : s === "falha" ? "Falha" : s;
}
function predominant(posts: any[]): string {
  if (posts.some(p => p.status === "falha")) return "falha";
  if (posts.some(p => p.status === "agendado")) return "agendado";
  return "publicado";
}
function formatLabel(t: string) { return t === "reels" ? "Reels" : t === "story" ? "Stories" : "Feed"; }

export default function Fila() {
  const [posts, setPosts] = useState<any[]>([]);
  const [tab, setTab] = useState("agendado");
  const [pageFilter, setPageFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [view, setView] = useState<"grade" | "lista">("grade");
  const [selLotes, setSelLotes] = useState<string[]>([]);
  const [pageNum, setPageNum] = useState(1);
  const [modal, setModal] = useState<Lote | null>(null);
  const [editing, setEditing] = useState(false);
  const [editMsg, setEditMsg] = useState("");
  const [editFc, setEditFc] = useState("");
  const [editWhen, setEditWhen] = useState("");
  const [timeZone, setTimeZone] = usePanelTimeZone();
  const [msg, setMsg] = useState("");

  async function load() { const d = await api("/api/posts"); setPosts(d.posts || []); }
  useEffect(() => { load(); }, []);
  useEffect(() => { setPageNum(1); setSelLotes([]); }, [tab, pageFilter, typeFilter]);

  const counts = useMemo(() => ({
    agendado: posts.filter(p => p.status === "agendado").length,
    publicado: posts.filter(p => p.status === "publicado").length,
    falha: posts.filter(p => p.status === "falha").length,
  }), [posts]);

  const pageNames = useMemo(() => Array.from(new Set(posts.map(p => p.pageName))).sort(), [posts]);

  const lotes: Lote[] = useMemo(() => {
    const filtered = posts.filter(p => p.status === tab && (!pageFilter || p.pageName === pageFilter) && (!typeFilter || p.postType === typeFilter));
    const map = new Map<string, any[]>();
    for (const p of filtered) {
      const key = p.batchId || `solo-${p.id}`;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(p);
    }
    return Array.from(map.entries()).map(([key, ps]) => {
      const sorted = [...ps].sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime());
      return { key, posts: sorted, first: sorted[0] };
    }).sort((a, b) => new Date(b.first.scheduledAt).getTime() - new Date(a.first.scheduledAt).getTime());
  }, [posts, tab, pageFilter, typeFilter]);

  const totalPages = Math.max(1, Math.ceil(lotes.length / 12));
  const pageLotes = lotes.slice((pageNum - 1) * 12, pageNum * 12);
  const selectedPosts = lotes.filter(l => selLotes.includes(l.key)).flatMap(l => l.posts);
  const selectedIds = selectedPosts.map(p => p.id);

  function toggleLote(key: string) { setSelLotes(s => s.includes(key) ? s.filter(x => x !== key) : [...s, key]); }
  function selectAllVisible(checked: boolean) { setSelLotes(checked ? pageLotes.map(l => l.key) : []); }

  async function bulkDeleteIds(ids: number[]) {
    if (!ids.length) return;
    if (!confirm(`Apagar ${ids.length} post(s)?`)) return;
    await api("/api/posts/bulk-delete", { method: "POST", body: JSON.stringify({ ids }) });
    setSelLotes([]); setModal(null); load();
  }
  async function bulkReschedule() {
    const targets = selectedPosts.filter(p => p.status === "agendado" || p.status === "falha");
    if (!targets.length) { alert("Selecione lotes com posts agendados ou com falha."); return; }
    const tz = storedPanelTimeZone();
    const nova = prompt("Nova data e hora (AAAA-MM-DDTHH:MM) — horário de Brasília:", toPanelInputValue(targets[0].scheduledAt, tz));
    if (!nova) return;
    const iso = panelInputToIso(nova, tz);
    if (!iso) { alert("Horário inválido. Confira a data e a hora."); return; }
    const err = pastScheduleError(parsePanelDateTime(nova, tz));
    if (err) { alert(err); return; }
    const r = await api("/api/posts/bulk-edit", { method: "POST", body: JSON.stringify({ ids: targets.map(p => p.id), scheduledAt: iso }) });
    if (!r.ok) { alert(r.error || "Não foi possível reagendar."); return; }
    showToast(`✅ Reagendado para ${fmtDate(iso)} (Brasília)`);
    setSelLotes([]); load();
  }
  async function runRobot() {
    setMsg("Rodando o robô…");
    const r = await api("/api/robot/run", { method: "POST" });
    setMsg(r.ok ? `Robô: ${r.published} publicado(s), ${r.failed} falha(s).` : `Erro: ${r.error}`);
    load();
  }

  function openModal(lote: Lote, edit = false) {
    setModal(lote);
    setEditing(edit);
    setEditMsg(lote.first.message || "");
    setEditFc(lote.first.firstComment || "");
    setEditWhen(toPanelInputValue(lote.first.scheduledAt, timeZone));
  }
  async function saveLoteEdit() {
    if (!modal) return;
    const body: any = { ids: modal.posts.map(p => p.id), message: editMsg, firstComment: editFc };
    // Só reagenda se o horário mudou: editar a legenda de um post vencido
    // continua liberado, mas horário novo vencido é recusado.
    const editInstant = editWhen ? parsePanelDateTime(editWhen, timeZone) : null;
    const originalMinute = Math.floor(new Date(modal.first.scheduledAt).getTime() / 60000);
    if (editInstant && Math.floor(editInstant.getTime() / 60000) !== originalMinute) {
      const err = pastScheduleError(editInstant);
      if (err) { alert(err); return; }
      body.scheduledAt = editInstant.toISOString();
    }
    const r = await api("/api/posts/bulk-edit", { method: "POST", body: JSON.stringify(body) });
    if (!r.ok) { alert(r.error || "Não foi possível salvar o lote."); return; }
    if (body.scheduledAt) showToast(`✅ Reagendado para ${fmtDate(body.scheduledAt)} (Brasília)`);
    setModal(null); load();
  }

  async function publishLoteNow() {
    if (!modal) return;
    if (!confirm("Publicar este lote agora? A primeira página sai na hora e as demais pelo intervalo entre páginas.")) return;
    const r = await api("/api/posts/publish-now", { method: "POST", body: JSON.stringify({ ids: modal.posts.map(p => p.id) }) });
    if (!r.ok) { alert(r.error || "Não foi possível publicar agora."); return; }
    if (r.paused) { alert("Publicações pausadas no painel: nada foi publicado."); return; }
    if (r.failed) { alert(`Publicar agora: ${r.published} publicado(s), ${r.failed} falha(s). Veja o erro na fila.`); }
    else showToast(`✅ Publicado agora${r.scheduledLater ? ` · ${r.scheduledLater} pelo intervalo` : ""}`);
    setModal(null); load();
  }

  // Refresh modal data after individual edits
  const modalFresh: Lote | null = modal ? (lotes.find(l => l.key === modal.key) || (posts.filter(p => (p.batchId || `solo-${p.id}`) === modal.key).length ? { key: modal.key, posts: posts.filter(p => (p.batchId || `solo-${p.id}`) === modal.key), first: posts.filter(p => (p.batchId || `solo-${p.id}`) === modal.key)[0] } : null)) : null;

  return (
    <div>
      <h1>Fila de Posts</h1>
      <p className="sub">Agendados, publicados e falhas. O robô publica os vencidos a cada 5 minutos.</p>
      <PauseControls />
      {msg && <div className="alert aviso">{msg}</div>}
      <div className="tabs">
        {[["agendado", `Agendados (${counts.agendado})`], ["publicado", `Publicados (${counts.publicado})`], ["falha", `Falhas (${counts.falha})`]].map(([v, l]) => (
          <button key={v} className={`tab${tab === v ? " active" : ""}`} onClick={() => setTab(v)}>{l}</button>
        ))}
      </div>
      <div className="row" style={{ marginBottom: 14 }}>
        <select value={pageFilter} onChange={e => setPageFilter(e.target.value)} style={{ width: "auto", margin: 0 }}>
          <option value="">Todas as Páginas</option>
          {pageNames.map(n => <option key={n} value={n}>{n}</option>)}
        </select>
        <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)} style={{ width: "auto", margin: 0 }}>
          <option value="">Todos</option><option value="feed">Feed</option><option value="reels">Reels</option><option value="story">Stories</option>
        </select>
        <label className="check"><input type="checkbox" checked={pageLotes.length > 0 && pageLotes.every(l => selLotes.includes(l.key))} onChange={e => selectAllVisible(e.target.checked)} /> Selecionar todos</label>
        <button className="btn small sec" onClick={load}>Atualizar</button>
        <button className="btn small sec" onClick={runRobot}>Rodar robô agora</button>
        <div className="segbtns" style={{ margin: 0 }}>
          <button className={`segbtn${view === "grade" ? " active" : ""}`} onClick={() => setView("grade")}>Grade</button>
          <button className={`segbtn${view === "lista" ? " active" : ""}`} onClick={() => setView("lista")}>Lista</button>
        </div>
        {selLotes.length > 0 && <>
          <button className="btn small sec" onClick={bulkReschedule}>Reagendar ({selectedIds.length})</button>
          <button className="btn small danger" onClick={() => bulkDeleteIds(selectedIds)}>Apagar ({selectedIds.length})</button>
        </>}
      </div>

      {pageLotes.length === 0 ? <div className="empty">Nada por aqui neste filtro.</div> : view === "grade" ? (
        <div className="grid">
          {pageLotes.map(l => {
            const st = predominant(l.posts);
            const media = l.first.mediaUrls?.[0];
            const fbUrl = st === "publicado" ? facebookPostUrl(l.posts.find(p => p.fbPostId)?.fbPostId) : null;
            return (
              <div key={l.key} className="lotecard">
                <div className="row" style={{ justifyContent: "space-between" }}>
                  <input type="checkbox" checked={selLotes.includes(l.key)} onChange={() => toggleLote(l.key)} aria-label="Selecionar lote" />
                  <FacebookIcon size={28} />
                  <span className="badge">{l.posts.length} páginas</span>
                  <span className="badge">{formatLabel(l.first.postType)}</span>
                  <span className={`badge ${st}`}>{statusLabel(st)}</span>
                </div>
                {media && isImage(media) && <img src={media} alt="" className="preview-media" style={{ marginTop: 10 }} />}
                <p style={{ margin: "10px 0 6px" }}>{(l.first.message || "(mídia/link)").slice(0, 120)}{l.first.firstComment ? " 💬" : ""}</p>
                <p style={{ color: "var(--muted)", fontSize: 13, margin: "4px 0" }}>📅 {fmtDate(l.first.scheduledAt)}</p>
                <p style={{ color: "var(--muted)", fontSize: 13, margin: "4px 0" }}>Criado em {fmtDate(l.first.createdAt)}</p>
                <div className="row" style={{ marginTop: 8 }}>
                  <button className="btn small" onClick={() => openModal(l)}>Ver</button>
                  {fbUrl && <a className="btn small sec" href={fbUrl} target="_blank" rel="noreferrer">Ver no Facebook</a>}
                  <button className="btn small sec" onClick={() => openModal(l, true)}>Editar lote</button>
                  <button className="btn small danger" onClick={() => bulkDeleteIds(l.posts.map(p => p.id))}>Excluir lote</button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="card"><table>
          <thead><tr><th></th><th>Páginas</th><th>Status</th><th>Legenda</th><th>Data/hora</th><th></th></tr></thead>
          <tbody>{pageLotes.map(l => {
            const st = predominant(l.posts);
            const fbUrl = st === "publicado" ? facebookPostUrl(l.posts.find(p => p.fbPostId)?.fbPostId) : null;
            return (
              <tr key={l.key}>
                <td><input type="checkbox" checked={selLotes.includes(l.key)} onChange={() => toggleLote(l.key)} /></td>
                <td>{l.posts.length} páginas</td>
                <td><span className={`badge ${st}`}>{statusLabel(st)}</span></td>
                <td>{(l.first.message || "(mídia/link)").slice(0, 70)}{l.first.firstComment ? " 💬" : ""}</td>
                <td>{fmtDate(l.first.scheduledAt)}</td>
                <td className="row">
                  <button className="btn small sec" onClick={() => openModal(l)}>Ver</button>
                  {fbUrl && <a className="btn small sec" href={fbUrl} target="_blank" rel="noreferrer">Ver no Facebook</a>}
                  <button className="btn small danger" onClick={() => bulkDeleteIds(l.posts.map(p => p.id))}>🗑</button>
                </td>
              </tr>
            );
          })}</tbody></table></div>
      )}

      {lotes.length > 12 && (
        <div className="row" style={{ marginTop: 14, justifyContent: "center" }}>
          <button className="btn small sec" disabled={pageNum <= 1} onClick={() => setPageNum(p => p - 1)}>Anterior</button>
          <span>Página {pageNum} de {totalPages}</span>
          <button className="btn small sec" disabled={pageNum >= totalPages} onClick={() => setPageNum(p => p + 1)}>Próxima</button>
        </div>
      )}
      {modalFresh && (
        <div className="modal-backdrop" onClick={() => setModal(null)}>
          <div className="modal" style={{ maxWidth: 720 }} onClick={e => e.stopPropagation()}>
            <div className="row" style={{ justifyContent: "space-between" }}>
              <h2 style={{ margin: 0 }}>{modalFresh.posts.length} páginas · {formatLabel(modalFresh.first.postType).toUpperCase()}</h2>
              <button className="btn sec small" onClick={() => setModal(null)}>Fechar</button>
            </div>
            {!editing ? <>
              <h3 style={{ marginTop: 16 }}>CONTEÚDO DA PUBLICAÇÃO</h3>
              {modalFresh.first.mediaUrls?.[0] && isImage(modalFresh.first.mediaUrls[0]) && <img src={modalFresh.first.mediaUrls[0]} alt="" className="preview-media" />}
              {modalFresh.first.mediaUrls?.[0] && !isImage(modalFresh.first.mediaUrls[0]) && <p className="mono">{modalFresh.first.mediaUrls[0]}</p>}
              <p style={{ whiteSpace: "pre-wrap" }}>{modalFresh.first.message || "(sem legenda)"}</p>
              <h3>Detalhes</h3>
              <p style={{ fontSize: 14 }}>
                {(() => {
                  const times = modalFresh.posts.map(p => new Date(p.scheduledAt).getTime());
                  const diff = Math.max(...times) - Math.min(...times);
                  return diff > 0 ? <>Intervalo entre páginas: {Math.round(diff / 1000)} segundo(s) entre a primeira e a última<br/></> : null;
                })()}
                Exclusão do post: {modalFresh.first.deleteAt ? `programada para ${fmtDate(modalFresh.first.deleteAt)}` : "não programada"}<br/>
                Criado em: {fmtDate(modalFresh.first.createdAt)}<br/>
                Comentário: {modalFresh.first.firstComment ? "Ativado" : "Não"}
                {(() => { const u = facebookPostUrl(modalFresh.posts.find(p => p.fbPostId)?.fbPostId); return u ? <><br/><a href={u} target="_blank" rel="noreferrer">Ver no Facebook ↗</a></> : null; })()}
              </p>
              {modalFresh.first.firstComment && <>
                <h3>AUTOMAÇÃO DE COMENTÁRIO</h3>
                <p style={{ whiteSpace: "pre-wrap", fontSize: 14 }}>1º comentário: {modalFresh.first.firstComment}</p>
                {modalFresh.first.secondComment && <p style={{ whiteSpace: "pre-wrap", fontSize: 14 }}>2º comentário: {modalFresh.first.secondComment}{modalFresh.first.secondCommentAt ? ` — ${fmtDate(modalFresh.first.secondCommentAt)}` : ""}</p>}
              </>}
              <button className="btn sec small" onClick={() => { setEditing(true); setEditMsg(modalFresh.first.message || ""); setEditFc(modalFresh.first.firstComment || ""); setEditWhen(toPanelInputValue(modalFresh.first.scheduledAt, timeZone)); }}>Editar legenda / comentário / horário de todas as páginas</button>
            </> : <>
              <label>Legenda</label>
              <textarea rows={4} value={editMsg} onChange={e => setEditMsg(e.target.value)} />
              <label>1º comentário</label>
              <textarea rows={2} value={editFc} onChange={e => setEditFc(e.target.value)} />
              <label>Novo horário</label>
              <div className="row" style={{ gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                <input type="datetime-local" value={editWhen} onChange={e => setEditWhen(e.target.value)} style={{ width: "auto" }} />
                <TimezoneSelect value={timeZone} onChange={(tz) => {
                  // Trocar o fuso mantém o mesmo instante, só muda como ele é escrito.
                  const atual = editWhen ? parsePanelDateTime(editWhen, timeZone) : null;
                  setTimeZone(tz);
                  if (atual) setEditWhen(toPanelInputValue(atual, tz));
                }} />
              </div>
              <p style={{ color: "var(--muted)", fontSize: 12, margin: "4px 0 8px" }}>A fila mostra sempre em horário de Brasília.</p>
              <div className="row"><button className="btn" onClick={saveLoteEdit}>Salvar lote</button><button className="btn" style={{ background: "#16a34a" }} onClick={publishLoteNow}>⚡ Publicar agora</button><button className="btn sec" onClick={() => setEditing(false)}>Voltar</button></div>
            </>}
            <h3 style={{ marginTop: 18 }}>PÁGINAS ({modalFresh.posts.length})</h3>
            <table><thead><tr><th>Nome</th><th>Realizado em</th><th>Status / mensagem</th><th>Ações</th></tr></thead>
              <tbody>{modalFresh.posts.map((p: any) => (
                <tr key={p.id}>
                  <td>{p.pageName}</td><td>{fmtDate(p.publishedAt)}</td>
                  <td><span className={`badge ${p.status}`}>{statusLabel(p.status)}</span>{p.error && <div style={{ color: "var(--erro)", fontSize: 12 }}>{p.error}</div>}</td>
                  <td className="row">
                    {p.status === "publicado" && facebookPostUrl(p.fbPostId) && <a className="btn small sec" href={facebookPostUrl(p.fbPostId)!} target="_blank" rel="noreferrer">Ver no Facebook</a>}
                    <button className="btn small sec" onClick={async () => { const tz = storedPanelTimeZone(); const nova = prompt("Novo horário (AAAA-MM-DDTHH:MM) — horário de Brasília:", toPanelInputValue(p.scheduledAt, tz)); if (!nova) return; const iso = panelInputToIso(nova, tz); if (!iso) { alert("Horário inválido. Confira a data e a hora."); return; } const err = pastScheduleError(parsePanelDateTime(nova, tz)); if (err) { alert(err); return; } const r = await api(`/api/posts/${p.id}`, { method: "PATCH", body: JSON.stringify({ scheduledAt: iso }) }); if (!r.ok) { alert(r.error || "Não foi possível reagendar."); return; } showToast(`✅ Reagendado para ${fmtDate(iso)} (Brasília)`); load(); }}>Editar esta página</button>
                    <button className="btn small danger" onClick={async () => { if (confirm("Remover este post?")) { await api(`/api/posts/${p.id}`, { method: "DELETE" }); load(); } }}>Remover</button>
                  </td>
                </tr>
              ))}</tbody></table>
            <div className="row" style={{ marginTop: 16, justifyContent: "space-between" }}>
              <button className="btn danger" onClick={() => bulkDeleteIds(modalFresh.posts.map(p => p.id))}>Apagar lote inteiro</button>
              <button className="btn sec" onClick={() => setModal(null)}>Fechar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
