"use client";
import { useEffect, useState } from "react";
import { api, fmtDate } from "@/components/api";

export default function Inbox() {
  const [items, setItems] = useState<any[]>([]);
  const [msg, setMsg] = useState("");
  async function load() { const d = await api("/api/inbox"); setItems(d.items || []); }
  useEffect(() => { load(); }, []);
  async function sync() {
    setMsg("Sincronizando conversas…");
    const r = await api("/api/inbox", { method: "POST" });
    setMsg(r.ok ? `Sincronização concluída (${r.synced} conversa(s)).` : `Erro: ${r.error}`);
    load();
  }
  return (
    <div>
      <h1>Caixa de Entrada</h1>
      <p className="sub">Versão básica: lista as conversas recentes das suas Páginas. Responder mensagens continua no Facebook/Messenger.</p>
      {msg && <div className="alert aviso">{msg}</div>}
      <button className="btn" onClick={sync} style={{ marginBottom: 14 }}>Sincronizar agora</button>
      {items.length === 0 ? <div className="empty">Nenhuma conversa sincronizada ainda.</div> : (
        <div className="card"><table><thead><tr><th>Quando</th><th>Página</th><th>Quem</th><th>Resumo</th></tr></thead>
          <tbody>{items.map((i: any) => <tr key={i.id}><td>{fmtDate(i.receivedAt)}</td><td>{i.pageName}</td><td>{i.senderName}</td><td>{i.message}</td></tr>)}</tbody></table></div>
      )}
    </div>
  );
}
