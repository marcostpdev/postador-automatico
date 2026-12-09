"use client";
import { useEffect, useState } from "react";
import { api, fmtDate } from "@/components/api";

export default function Insights() {
  const [rows, setRows] = useState<any[] | null>(null);
  const [period, setPeriod] = useState("30dias");
  const [erro, setErro] = useState("");
  const [posts, setPosts] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<any>(null);
  const [postMetrics, setPostMetrics] = useState<any>(null);
  const [postMsg, setPostMsg] = useState("");
  async function load(p=period) {
    setErro("");
    const d = await api(`/api/insights?period=${p}`);
    if (d.ok) setRows(d.insights); else setErro(d.error || "Erro ao carregar.");
    const pp = await api("/api/posts"); setPosts((pp.posts||[]).filter((x:any)=>x.status==="publicado"));
  }
  useEffect(() => { load("30dias"); }, []);
  const okRows = (rows||[]).filter((r:any)=>!r.error);
  const sum = (fn:(r:any)=>number|null|undefined)=> okRows.reduce((a:number,r:any)=>{ const v=fn(r); return a+(typeof v==="number"?v:0); },0);
  const hasVar = okRows.some((r:any)=> r.metrics?.page_fan_adds_unique!==undefined || r.metrics?.page_fan_removes_unique!==undefined);
  const varSum = okRows.reduce((a:number,r:any)=> a + ((r.metrics?.page_fan_adds_unique||0)-(r.metrics?.page_fan_removes_unique||0)),0);
  const periodLabel = period==="hoje"?"hoje":period==="7dias"?"7 dias":"período";
  async function openPost(p:any){ setSelected(p); setPostMetrics(null); setPostMsg("Carregando métricas…"); const d=await api(`/api/insights/post?postId=${p.id}`); if(d.ok){ setPostMetrics(d.metrics); setPostMsg(""); } else setPostMsg(d.error||"Sem métricas."); }
  const filteredPosts = posts.filter((p:any)=> !search || (p.message||"").toLowerCase().includes(search.toLowerCase()));
  return (
    <div>
      <h1>Insights</h1>
      <p className="sub">Números das suas Páginas e posts, direto da Meta — tudo liberado.</p>
      <div className="row" style={{marginBottom:14}}>
        <div className="segbtns">{[["hoje","Hoje"],["7dias","7 dias"],["30dias","30 dias"]].map(([v,l])=><button key={v} className={`segbtn ${period===v?"active":""}`} onClick={()=>{setPeriod(v); load(v);}}>{l}</button>)}</div>
        <button className="btn" onClick={()=>load()}>Atualizar métricas</button>
      </div>
      {erro && <div className="alert erro">{erro}</div>}
      {!rows ? <p>Carregando…</p> : rows.length === 0 ? <div className="empty">Nenhuma Página conectada ainda.</div> : (
        <>
        <div className="grid">
          <div className="card"><div className="stat">{sum(r=>r.metrics?.page_impressions_unique)}</div><div className="statlabel">ALCANCE — no {periodLabel}</div></div>
          <div className="card"><div className="stat">{sum(r=>r.metrics?.videoViews ?? r.metrics?.page_video_views)}</div><div className="statlabel">VIEWS DE VÍDEO</div></div>
          <div className="card"><div className="stat">{sum(r=>r.metrics?.viewsTotal ?? r.metrics?.page_views_total)}</div><div className="statlabel">VISITAS À PÁGINA</div></div>
          <div className="card"><div className="stat">{sum(r=>r.metrics?.page_post_engagements)}</div><div className="statlabel">ENGAJAMENTOS</div></div>
          <div className="card"><div className="stat">{sum(r=>r.fanCount)}</div><div className="statlabel">SEGUIDORES TOTAIS</div></div>
          <div className="card"><div className="stat">{hasVar?varSum:"—"}</div><div className="statlabel">VAR. SEGUIDORES</div></div>
        </div>
        {rows.map((r: any) => (
          <div key={r.pageId} className="card">
            <h2>{r.name}</h2>
            {r.error ? <div className="alert erro">{r.error}</div> : (
              <div className="grid">
                <div><div className="stat">{r.fanCount ?? "—"}</div><div className="statlabel">Seguidores totais</div></div>
                <div><div className="stat">{r.metrics?.page_impressions_unique ?? "—"}</div><div className="statlabel">Alcance</div></div>
                <div><div className="stat">{r.metrics?.videoViews ?? r.metrics?.page_video_views ?? "—"}</div><div className="statlabel">Views de vídeo</div></div>
                <div><div className="stat">{r.metrics?.viewsTotal ?? r.metrics?.page_views_total ?? "—"}</div><div className="statlabel">Visitas à Página</div></div>
                <div><div className="stat">{r.metrics?.page_post_engagements ?? "—"}</div><div className="statlabel">Engajamentos</div></div>
                <div><div className="stat">{(r.metrics?.page_fan_adds_unique!==undefined)?((r.metrics.page_fan_adds_unique||0)-(r.metrics.page_fan_removes_unique||0)):"—"}</div><div className="statlabel">Var. seguidores</div></div>
              </div>
            )}
          </div>
        ))}
        </>
      )}
      <div className="card"><h2>Posts Publicados</h2>
        <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar no texto do post..." />
        <h3>Desempenho por Publicação</h3>
        {filteredPosts.length===0 ? <div className="empty">Nenhum post publicado encontrado.</div> : filteredPosts.map((p:any)=>(
          <div key={p.id} className="row" style={{justifyContent:"space-between",borderBottom:"1px solid var(--border)",padding:"10px 0",cursor:"pointer"}} onClick={()=>openPost(p)}>
            <span><strong>{p.pageName}</strong> · {fmtDate(p.publishedAt||p.scheduledAt)}<br/><span>{(p.message||"").slice(0,140)||"(sem legenda)"}</span>{Array.isArray(p.mediaUrls)&&p.mediaUrls[0] && <><br/><img src={p.mediaUrls[0]} alt="" style={{width:80,height:80,objectFit:"cover",borderRadius:8}} /></>}</span>
            <button className="btn small sec">Ver desempenho</button>
          </div>
        ))}
      </div>
      {selected && (
        <div className="modal-backdrop" onClick={()=>setSelected(null)}><div className="modal" onClick={e=>e.stopPropagation()}>
          <h2>Detalhes do post</h2>
          <p><strong>{selected.pageName}</strong> · {fmtDate(selected.publishedAt||selected.scheduledAt)}</p>
          <p>{selected.message||"(sem legenda)"}</p>
          {Array.isArray(selected.mediaUrls)&&selected.mediaUrls.map((u:string,i:number)=><img key={i} src={u} alt="" className="preview-media" />)}
          {postMsg && <div className="alert aviso">{postMsg}</div>}
          {postMetrics && <div className="grid">
            <div><div className="stat">{postMetrics.post_impressions_unique ?? "—"}</div><div className="statlabel">Alcance</div></div>
            <div><div className="stat">{postMetrics.post_engaged_users ?? "—"}</div><div className="statlabel">Usuários engajados</div></div>
            <div><div className="stat">{postMetrics.post_clicks ?? "—"}</div><div className="statlabel">Cliques</div></div>
            <div><div className="stat">{postMetrics.post_reactions_by_type_total ?? "—"}</div><div className="statlabel">Reações</div></div>
          </div>}
          <button className="btn sec" onClick={()=>setSelected(null)} style={{marginTop:12}}>Fechar</button>
        </div></div>
      )}
    </div>
  );
}
