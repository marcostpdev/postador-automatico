"use client";
import { useEffect, useMemo, useState } from "react";
import { api, fmtDate } from "@/components/api";

export default function Inbox() {
  const [items, setItems] = useState<any[]>([]);
  const [msg, setMsg] = useState("");
  const [pageFilter, setPageFilter] = useState("");
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState("tudo");
  const [selectedKey, setSelectedKey] = useState<string|null>(null);
  async function load() { const d = await api("/api/inbox"); setItems(d.items || []); }
  useEffect(() => { load(); }, []);
  async function sync() {
    setMsg("Sincronizando conversas…");
    const r = await api("/api/inbox", { method: "POST" });
    setMsg(r.ok ? `Sincronização concluída (${r.synced} conversa(s)).` : `Erro: ${r.error}`);
    load();
  }
  const pagesList = useMemo(()=>{ const m=new Map(); items.forEach((i:any)=>m.set(i.pageId,i.pageName)); return [...m.entries()]; },[items]);
  const groups = useMemo(()=>{
    const map=new Map<string,any[]>();
    items.forEach((i:any)=>{ const k=`${i.pageId}:${i.senderName||"Contato"}`; if(!map.has(k)) map.set(k,[]); map.get(k)!.push(i); });
    let arr=[...map.entries()].map(([key,msgs])=>{ const sorted=[...msgs].sort((a:any,b:any)=> new Date(b.receivedAt||0).getTime()-new Date(a.receivedAt||0).getTime()); return {key, msgs:sorted, last:sorted[0], sender:sorted[0].senderName||"Contato", pageName:sorted[0].pageName, pageId:sorted[0].pageId}; });
    if(pageFilter) arr=arr.filter(g=>String(g.pageId)===pageFilter);
    if(search) arr=arr.filter(g=>g.sender.toLowerCase().includes(search.toLowerCase()));
    return arr;
  },[items,pageFilter,search]);
  const selected = groups.find(g=>g.key===selectedKey) || null;
  const initials=(n:string)=> n.split(" ").map(s=>s[0]).slice(0,2).join("").toUpperCase();
  return (
    <div>
      <h1>Caixa de Entrada</h1>
      <p className="sub">Caixa de Entrada Unificada — Selecione uma conversa para responder mensagens do Facebook.</p>
      {msg && <div className="alert aviso">{msg}</div>}
      <button className="btn" onClick={sync} style={{ marginBottom: 14 }}>Sincronizar agora</button>
      <div className="cols2" style={{gridTemplateColumns:"minmax(0,380px) minmax(0,1fr)"}}>
        <div className="card">
          <label>Filtrar por página</label>
          <select value={pageFilter} onChange={e=>setPageFilter(e.target.value)}><option value="">Todas as Páginas</option>{pagesList.map(([id,name]:any)=><option key={id} value={id}>{name}</option>)}</select>
          <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar por nome..." />
          <div className="tabs">{[["tudo","Tudo"],["dms","DMs"],["comentarios","Comentários"]].map(([v,l])=><button key={v} className={`tab ${tab===v?"active":""}`} onClick={()=>setTab(v)}>{l}</button>)}</div>
          {tab==="comentarios" ? <div className="alert aviso">Os comentários aparecem na publicação — abra o post no Facebook para ver e responder aos comentários.</div> : groups.length===0 ? <div className="empty">Nenhuma conversa sincronizada ainda.</div> : (
            <div className="chatlist">{groups.map(g=>(
              <div key={g.key} className="chatitem" onClick={()=>setSelectedKey(g.key)} style={{cursor:"pointer",background:selectedKey===g.key?"var(--card2)":"transparent"}}>
                <span className="avatarini">{initials(g.sender)}</span>
                <div style={{flex:1,minWidth:0}}><strong>{g.sender}</strong><div className="helptext" style={{margin:0}}>PARA: {g.pageName}</div><div style={{whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{g.last.message}</div><div className="helptext" style={{margin:0}}>{fmtDate(g.last.receivedAt)}</div></div>
              </div>
            ))}</div>
          )}
        </div>
        <div className="card">
          {!selected ? <p>Caixa de Entrada Unificada — Selecione uma conversa para responder mensagens do Facebook.</p> : (
            <div>
              <div className="row"><span className="avatarini">{initials(selected.sender)}</span><div><strong>{selected.sender}</strong><div className="helptext" style={{margin:0}}>Facebook · {selected.pageName}</div></div></div>
              <div style={{marginTop:16,display:"flex",flexDirection:"column",gap:8}}>
                {[...selected.msgs].sort((a:any,b:any)=> new Date(a.receivedAt||0).getTime()-new Date(b.receivedAt||0).getTime()).map((m:any)=><div key={m.id} className="chatmsg"><div>{m.message}</div><div className="helptext" style={{margin:0}}>{fmtDate(m.receivedAt)}</div></div>)}
              </div>
              <div style={{marginTop:16}}>
                <textarea rows={2} disabled placeholder="Digite sua mensagem..." />
                <p className="helptext">Responder por aqui depende da permissão de mensagens (pages_messaging) do seu app na Meta — por enquanto, responda pelo Messenger.</p>
                <a className="btn sec" href="https://www.messenger.com/" target="_blank" rel="noreferrer">Abrir no Messenger</a>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
