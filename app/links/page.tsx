"use client";
import { useEffect, useState } from "react";
import { api, fmtDate } from "@/components/api";

export default function Links() {
  const [links, setLinks] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [url, setUrl] = useState("");
  const [tag, setTag] = useState("");
  const [customCode, setCustomCode] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [tab, setTab] = useState("metricas");
  const [search, setSearch] = useState("");
  const [msg, setMsg] = useState<any>(null);
  async function load() { const d = await api("/api/links"); setLinks(d.links || []); setStats(d.stats||null); }
  useEffect(() => { load(); }, []);
  async function create() {
    const r = await api("/api/links", { method: "POST", body: JSON.stringify({ url, tag: tag||undefined, customCode: customCode||undefined, expiresAt: expiresAt||undefined }) });
    if (r.ok) { setUrl(""); setTag(""); setCustomCode(""); setExpiresAt(""); setMsg({ tipo: "ok", texto: "Link criado!" }); load(); }
    else setMsg({ tipo: "erro", texto: r.error });
  }
  function clear(){ setUrl(""); setTag(""); setCustomCode(""); setExpiresAt(""); }
  const origin = typeof window !== "undefined" ? location.origin : "";
  const filtered = links.filter((l:any)=>{ const q=search.toLowerCase(); return !q || (l.tag||"").toLowerCase().includes(q) || l.code.toLowerCase().includes(q) || l.url.toLowerCase().includes(q); });
  const maxDay = stats ? Math.max(1, ...stats.byDay.map((d:any)=>d.clicks)) : 1;
  return (
    <div>
      <h1>Encurtador de Links &amp; Analytics</h1>
      <p className="sub">Crie links curtos no seu próprio domínio e acompanhe os cliques.</p>
      {msg && <div className={`alert ${msg.tipo}`}>{msg.texto}</div>}
      <div className="card">
        <label>URL DO LINK *</label><input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" />
        <div className="row"><div className="col"><label>DATA DE EXPIRAÇÃO (OPCIONAL)</label><input type="date" value={expiresAt} onChange={e=>setExpiresAt(e.target.value)} /></div>
        <div className="col"><label>TAG OU NOME DA CAMPANHA (OPCIONAL)</label><input value={tag} onChange={e=>setTag(e.target.value)} /></div></div>
        <label>LINK PERSONALIZADO (OPCIONAL)</label>
        <div className="row"><span className="mono">{origin}/s/</span><input style={{flex:1}} value={customCode} onChange={e=>setCustomCode(e.target.value)} placeholder="meu-link" /></div>
        <p className="helptext">Deixe em branco para gerar um código automático.</p>
        <button className="btn sec" onClick={clear}>Limpar</button>{" "}<button className="btn" disabled={!url} onClick={create}>Cadastrar Link</button>
      </div>
      <div className="grid">
        <div className="card"><div className="stat">{stats?.today ?? 0}</div><div className="statlabel">CLIQUES HOJE</div></div>
        <div className="card"><div className="stat">{stats?.last7 ?? 0}</div><div className="statlabel">CLIQUES 7 DIAS</div></div>
        <div className="card"><div className="stat">{stats?.last30 ?? 0}</div><div className="statlabel">CLIQUES 30 DIAS</div></div>
        <div className="card"><div className="stat">{stats?.uniqueVisitors ?? 0}</div><div className="statlabel">VISITANTES ÚNICOS</div></div>
      </div>
      <p>Total geral de cliques: {stats?.total ?? links.reduce((a:any,l:any)=>a+(l.clicks||0),0)}</p>
      <div className="tabs">
        <button className={`tab ${tab==="metricas"?"active":""}`} onClick={()=>setTab("metricas")}>Métricas &amp; Gráficos</button>
        <button className={`tab ${tab==="gerenciador"?"active":""}`} onClick={()=>setTab("gerenciador")}>Gerenciador de Links ({links.length})</button>
      </div>
      {tab==="metricas" ? (
        <div>
          <div className="card"><h2>Trajetória de Cliques</h2>
            {stats ? <svg viewBox="0 0 600 160" style={{width:"100%",height:160}}>{stats.byDay.map((d:any,i:number)=>{ const h=Math.round((d.clicks/maxDay)*120); return <g key={d.day}><rect x={10+i*19} y={140-h} width={14} height={h} fill="#6d28d9"><title>{d.day}: {d.clicks}</title></rect></g>; })}<line x1="0" y1="140" x2="600" y2="140" stroke="#372e6b" /></svg> : <p>Carregando…</p>}
          </div>
          <div className="card"><h2>ORIGENS DO TRÁFEGO (REFERRERS)</h2>{!stats?.referrers?.length ? <p>Nenhum dado ainda.</p> : stats.referrers.map((r:any)=><div key={r.host} className="row" style={{justifyContent:"space-between"}}><span>{r.host}</span><span>{r.clicks}</span></div>)}</div>
          <div className="card"><h2>DISPOSITIVOS DE ACESSO</h2>{!stats?.devices?.length ? <p>Nenhum dado ainda.</p> : stats.devices.map((r:any)=><div key={r.device} className="row" style={{justifyContent:"space-between"}}><span>{r.device}</span><span>{r.clicks}</span></div>)}</div>
        </div>
      ) : (
        <div className="card">
          <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar por tag, link encurtado ou URL original..." />
          <p className="helptext">Exibindo {filtered.length} de {links.length} links</p>
          {filtered.length===0 ? <div className="empty">Nenhum link encontrado.</div> :
          <table><thead><tr><th>Curto</th><th>Destino</th><th>Tag</th><th>Cliques</th><th>Expiração</th><th></th></tr></thead>
            <tbody>{filtered.map((l: any) => (
              <tr key={l.id}>
                <td><a href={`/s/${l.code}`} target="_blank">{origin}/s/{l.code}</a> <button className="btn small sec" onClick={()=>navigator.clipboard?.writeText(`${origin}/s/${l.code}`)}>Copiar</button></td>
                <td className="mono">{l.url}</td><td>{l.tag||"—"}</td><td>{l.clicks}</td><td>{l.expiresAt?fmtDate(l.expiresAt):"—"}</td>
                <td><button className="btn small danger" onClick={async () => { await api("/api/links", { method: "POST", body: JSON.stringify({ deleteId: l.id }) }); load(); }}>Apagar</button></td>
              </tr>
            ))}</tbody></table>}
        </div>
      )}
    </div>
  );
}
