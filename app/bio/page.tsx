"use client";
import { useEffect, useState } from "react";
import { api } from "@/components/api";
import MediaUploader from "@/components/MediaUploader";

export default function Bio() {
  const [links, setLinks] = useState<any[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [photo, setPhoto] = useState("");
  const [photoArr, setPhotoArr] = useState<string[]>([]);
  const [colorPrimary, setColorPrimary] = useState("#6d28d9");
  const [colorBg, setColorBg] = useState("#0e0b1e");
  const [slug, setSlug] = useState("");
  const [msg, setMsg] = useState<any>(null);
  const [editMap, setEditMap] = useState<Record<number,{title:string,url:string}>>({});

  async function load() { const d = await api("/api/bio"); setLinks(d.links || []); setTitle(d.title||""); setDescription(d.description||""); setPhoto(d.photo||""); setPhotoArr(d.photo?[d.photo]:[]); setColorPrimary(d.colorPrimary||"#6d28d9"); setColorBg(d.colorBg||"#0e0b1e"); setSlug(d.slug||""); const m:any={}; (d.links||[]).forEach((l:any)=>m[l.id]={title:l.title,url:l.url}); setEditMap(m); }
  useEffect(() => { load(); }, []);
  async function saveProfile(){ const r=await api("/api/bio",{method:"POST",body:JSON.stringify({profile:{title,description,photo,colorPrimary,colorBg,slug}})}); setMsg(r.ok?{tipo:"ok",texto:"Alterações salvas!"}:{tipo:"erro",texto:r.error}); }
  async function addButton(){ const r=await api("/api/bio",{method:"POST",body:JSON.stringify({title:"Novo botão",url:"https://",position:links.length})}); if(r.ok) load(); }
  const origin = typeof window !== "undefined" ? location.origin : "";
  const effectivePhoto = photoArr[0] || photo;
  // keep photo in sync with uploader
  useEffect(()=>{ if(photoArr[0]!==undefined && photoArr[0]!==photo) setPhoto(photoArr[0]||""); },[photoArr]);

  return (
    <div>
      <div className="row" style={{justifyContent:"space-between"}}><h1>Construtor de Link na Bio</h1><button className="btn" onClick={saveProfile}>Salvar Alterações</button></div>
      <p className="sub">Sua página pública: <a href="/minhabio" target="_blank">{origin}/minhabio</a></p>
      {msg && <div className={`alert ${msg.tipo}`}>{msg.texto}</div>}
      <div className="cols2">
        <div>
          <div className="card"><h2>Configurações Básicas</h2>
            <label>URL Personalizada</label><div className="row"><span className="mono">{origin}/minhabio</span><input style={{flex:1}} value={slug} onChange={e=>setSlug(e.target.value)} placeholder="slug (opcional)" /></div>
            <label>Título / Nome</label><input value={title} onChange={e=>setTitle(e.target.value)} />
            <label>Foto de Perfil</label><input value={photo} onChange={e=>{setPhoto(e.target.value); setPhotoArr(e.target.value?[e.target.value]:[]);}} placeholder="https://… foto" />
            <MediaUploader value={photoArr} onChange={setPhotoArr} max={1} showUrlField={true} />
            <label>Descrição / Biografia</label><textarea rows={3} value={description} onChange={e=>setDescription(e.target.value)} />
            <div className="row"><div className="col"><label>Cor Principal (Botões)</label><input type="color" value={colorPrimary} onChange={e=>setColorPrimary(e.target.value)} /><input value={colorPrimary} onChange={e=>setColorPrimary(e.target.value)} /></div>
            <div className="col"><label>Cor de Fundo</label><input type="color" value={colorBg} onChange={e=>setColorBg(e.target.value)} /><input value={colorBg} onChange={e=>setColorBg(e.target.value)} /></div></div>
          </div>
          <div className="card"><h2>Botões e Links</h2>
            <button className="btn" onClick={addButton}>Adicionar Botão</button>
            {links.length===0 ? <div className="empty" style={{marginTop:12}}>Nenhum link ainda.</div> : links.map((l:any)=>(
              <div key={l.id} className="card" style={{marginTop:12}}>
                <label>Texto do botão</label><input value={editMap[l.id]?.title||""} onChange={e=>setEditMap({...editMap,[l.id]:{title:e.target.value,url:editMap[l.id]?.url||""}})} />
                <label>URL</label><input value={editMap[l.id]?.url||""} onChange={e=>setEditMap({...editMap,[l.id]:{title:editMap[l.id]?.title||"",url:e.target.value}})} />
                <div className="row">
                  <button className="btn small" onClick={async()=>{const v=editMap[l.id]; const r=await api("/api/bio",{method:"POST",body:JSON.stringify({id:l.id,title:v.title,url:v.url})}); if(r.ok) load();}}>Salvar</button>
                  <button className="btn small sec" onClick={async () => { await api("/api/bio", { method: "POST", body: JSON.stringify({ id: l.id, toggle: !l.active }) }); load(); }}>{l.active ? "Ocultar" : "Mostrar"}</button>
                  <button className="btn small danger" onClick={async () => { await api("/api/bio", { method: "POST", body: JSON.stringify({ deleteId: l.id }) }); load(); }}>🗑 Apagar</button>
                  {!l.active && <span>(oculto)</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="preview"><h2>Preview ao Vivo</h2>
          <div className="phone" style={{background:colorBg}}>
            <div style={{textAlign:"center",padding:20}}>
              {effectivePhoto ? <img src={effectivePhoto} alt="" style={{width:84,height:84,borderRadius:"50%",objectFit:"cover"}} /> : <span className="avatarini" style={{width:84,height:84,fontSize:32}}>{(title||"M").slice(0,1).toUpperCase()}</span>}
              <h3 style={{marginTop:12}}>{title||"Meus links"}</h3>
              {description && <p style={{color:"var(--muted)"}}>{description}</p>}
              {links.filter((l:any)=>l.active).map((l:any)=><a key={l.id} href={l.url} target="_blank" rel="noreferrer" className="btn" style={{display:"block",margin:"10px 0",padding:14,background:colorPrimary}}>{editMap[l.id]?.title||l.title}</a>)}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
