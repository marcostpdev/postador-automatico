"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "@/components/api";
import EmojiButton from "@/components/EmojiButton";

export default function Respostas() {
  const [rules, setRules] = useState<any[]>([]);
  const [pages, setPages] = useState<any[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number|null>(null);
  const [metricsId, setMetricsId] = useState<number|null>(null);
  const [name, setName] = useState("");
  const [pageId, setPageId] = useState("");
  const [listenOn, setListenOn] = useState("comentario");
  const [keywords, setKeywords] = useState("");
  const [dmMessage, setDmMessage] = useState("");
  const [publicReplies, setPublicReplies] = useState("");
  const [stage2Keywords, setStage2Keywords] = useState("");
  const [stage2Button, setStage2Button] = useState("");
  const [stage2Message, setStage2Message] = useState("");
  const [trackClicks, setTrackClicks] = useState(false);
  const [msg, setMsg] = useState<any>(null);
  const dmRef = useRef<HTMLTextAreaElement>(null);
  const formRef = useRef<HTMLDivElement>(null);

  async function load() {
    const r = await api("/api/rules"); setRules(r.rules || []);
    const a = await api("/api/accounts"); setPages(a.pages || []);
  }
  useEffect(() => { load(); }, []);
  const pageName = (id:any)=> !id ? "Todas as Páginas" : (pages.find((p:any)=>p.id===id)?.name || "Todas as Páginas");

  function resetForm(){ setEditingId(null); setName(""); setPageId(""); setListenOn("comentario"); setKeywords(""); setDmMessage(""); setPublicReplies(""); setStage2Keywords(""); setStage2Button(""); setStage2Message(""); setTrackClicks(false); }
  function edit(r:any){ setEditingId(r.id); setName(r.name||""); setPageId(r.pageId?String(r.pageId):""); setListenOn(r.listenOn||"comentario"); setKeywords(r.keyword||""); setDmMessage(r.reply||""); setPublicReplies(r.publicReplies||""); setStage2Keywords(r.stage2Keywords||""); setStage2Button(r.stage2Button||""); setStage2Message(r.stage2Message||""); setTrackClicks(!!r.trackClicks); setShowForm(true); setTimeout(()=>formRef.current?.scrollIntoView({behavior:"smooth"}),50); }

  async function save(){
    const payload:any={ name, pageId: pageId?Number(pageId):null, listenOn, keywords, dmMessage, publicReplies, stage2Keywords, stage2Button, stage2Message, trackClicks };
    if(editingId) payload.id=editingId, payload.update=true;
    const r=await api("/api/rules",{method:"POST",body:JSON.stringify(payload)});
    if(r.ok){ setMsg({tipo:"ok",texto: editingId?"Configuração atualizada!":"Configuração salva!"}); resetForm(); setShowForm(false); load(); } else setMsg({tipo:"erro",texto:r.error});
  }

  const activeCount = rules.filter((r:any)=>r.active).length;
  return (
    <div>
      <h1>Central de Respostas &amp; Automações</h1>
      <p className="sub">Regras por palavra-chave para comentários e DMs. Nota: os envios automáticos dependem da permissão pages_messaging do seu app na Meta.</p>
      {msg && <div className={`alert ${msg.tipo}`}>{msg.texto}</div>}
      <div className="row" style={{justifyContent:"space-between",marginBottom:14}}>
        <span>{activeCount} de {rules.length} regras ativas</span>
        <button className="btn" onClick={()=>{ if(showForm){setShowForm(false);resetForm();} else setShowForm(true); }}>+ Nova Configuração</button>
      </div>
      {showForm && (
      <div className="card" ref={formRef}>
        <h2>{editingId?"Editar Configuração":"Nova Configuração"}</h2>
        <h3>1. Configuração Básica</h3>
        <label>Nome da Regra *</label><input value={name} onChange={e=>setName(e.target.value)} placeholder="Ex.: Pedidos de preço" />
        <label>Conta Conectada *</label>
        <select value={pageId} onChange={e=>setPageId(e.target.value)}><option value="">Todas as Páginas</option>{pages.map((p:any)=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
        <h3>2. O Gatilho</h3>
        <label>Onde a regra escuta</label>
        <div className="row">
          {[["comentario","Comentário"],["dm","Mensagem na DM"],["ambos","Ambos"]].map(([v,l])=> <label key={v} className="check"><input type="radio" name="listen" checked={listenOn===v} onChange={()=>setListenOn(v)} /> {l}</label>)}
        </div>
        <label>Se alguém comentar as palavras (separe por vírgula): *</label>
        <input value={keywords} onChange={e=>setKeywords(e.target.value)} placeholder="preço, valor, quanto custa" />
        <p className="helptext">A regra será ativada sempre que alguém comentar qualquer uma dessas palavras em seus posts. Maiúsculas e minúsculas não importam.</p>
        <h3>3. A Ação</h3>
        <label>1. Enviar a Mensagem Direta na DM (Opcional):</label>
        <textarea ref={dmRef} rows={3} value={dmMessage} onChange={e=>setDmMessage(e.target.value)} />
        <div className="row"><EmojiButton textareaRef={dmRef} value={dmMessage} onChange={setDmMessage} /></div>
        <p className="helptext">Use {"{Nome}"} para o nome da pessoa e [Oi|Olá] para girar palavras.</p>
        <p className="helptext">Anti-Spam: a mesma pessoa só recebe esta DM automática uma vez a cada 7 dias.</p>
        <label>2. Roleta de Respostas Públicas (Opcional):</label>
        <textarea rows={3} value={publicReplies} onChange={e=>setPublicReplies(e.target.value)} placeholder={"Opção 1\nOpção 2\nOpção 3"} />
        <p className="helptext">Uma opção por linha. A cada disparo, uma resposta é sorteada para variar o comentário público.</p>
        <h3>4. Etapa 2 do funil (opcional)</h3>
        <label>Se a pessoa responder na DM (separe por vírgula):</label>
        <input value={stage2Keywords} onChange={e=>setStage2Keywords(e.target.value)} />
        <label>Botão na 1ª DM (opcional):</label>
        <input value={stage2Button} onChange={e=>setStage2Button(e.target.value)} maxLength={20} />
        <div className="charcount">{stage2Button.length}/20</div>
        <label>Enviar esta mensagem:</label>
        <textarea rows={2} value={stage2Message} onChange={e=>setStage2Message(e.target.value)} />
        <label className="check"><input type="checkbox" checked={trackClicks} onChange={e=>setTrackClicks(e.target.checked)} /> Contar cliques nos links</label>
        <div style={{marginTop:12}}><button className="btn" onClick={save}>Salvar Configuração</button>{editingId && <button className="btn sec" style={{marginLeft:8}} onClick={()=>{resetForm();setShowForm(false);}}>Cancelar</button>}</div>
      </div>)}
      {rules.length===0 ? <div className="empty">Nenhuma regra criada.</div> : rules.map((r:any)=>(
        <div key={r.id} className="card">
          <div className="row" style={{justifyContent:"space-between"}}><strong>{r.name||r.keyword}</strong><span className="badge" style={{background:r.active?"#065f46":"#374151"}}>{r.active?"Ativa":"Pausada"}</span></div>
          <p className="helptext">{pageName(r.pageId)}</p>
          <p><strong>GATILHO (COMENTÁRIO OU DM):</strong> {r.keyword}</p>
          <p><strong>AÇÃO (ENVIAR DM):</strong> {r.reply||"—"}</p>
          <div className="row">
            <button className="btn small sec" onClick={async()=>{await api("/api/rules",{method:"POST",body:JSON.stringify({id:r.id,toggle:!r.active})});load();}}>{r.active?"Desativar Automação":"Ativar Automação"}</button>
            <button className="btn small sec" onClick={()=>setMetricsId(metricsId===r.id?null:r.id)}>Métricas</button>
            <button className="btn small sec" onClick={()=>edit(r)}>Editar</button>
            <button className="btn small danger" onClick={async()=>{await api("/api/rules",{method:"POST",body:JSON.stringify({deleteId:r.id})});load();}}>Apagar</button>
          </div>
          {metricsId===r.id && (
            <div style={{marginTop:14}}>
              <div className="funnel">
                <div className="funnel-step"><strong>{r.triggeredCount||0}</strong> — Comentaram a palavra-chave</div>
                <div className="funnel-step"><strong>{r.publicRepliesCount||0}</strong> — Receberam a resposta no comentário</div>
                <div className="funnel-step"><strong>{r.dmsSentCount||0}</strong> — Receberam a DM</div>
                <div className="funnel-step"><strong>{r.dmsSeenCount||0}</strong> — Viram a DM</div>
              </div>
              <p className="helptext">Os envios automáticos dependem da permissão pages_messaging do app na Meta.</p>
            </div>
          )}
          <p className="helptext" style={{marginTop:10}}>{r.triggeredCount||0} dispararam · {r.dmsSentCount||0} DMs enviadas · {r.publicRepliesCount||0} respostas no comentário</p>
        </div>
      ))}
    </div>
  );
}
