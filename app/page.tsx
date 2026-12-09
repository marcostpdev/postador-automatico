"use client";
import { useEffect, useState } from "react";
import { api, fmtDate } from "@/components/api";

export default function Dashboard() {
  const [data, setData] = useState<any>(null);
  const [msg, setMsg] = useState("");

  async function load() {
    const [posts, acc] = await Promise.all([api("/api/posts"), api("/api/accounts")]);
    setData({ posts: posts.posts || [], accounts: acc.accounts || [], pages: acc.pages || [] });
  }
  useEffect(() => { load(); }, []);

  async function runRobot() {
    setMsg("Rodando o robô…");
    const r = await api("/api/robot/run", { method: "POST" });
    setMsg(r.ok ? `Robô: ${r.published} publicado(s), ${r.comments} comentário(s), ${r.failed} falha(s).` : `Erro: ${r.error}`);
    load();
  }

  if (!data) return <p>Carregando…</p>;
  const ag = data.posts.filter((p: any) => p.status === "agendado");
  const pub = data.posts.filter((p: any) => p.status === "publicado");
  const fal = data.posts.filter((p: any) => p.status === "falha");
  return (
    <div>
      <h1>Dashboard</h1>
      <p className="sub">Visão geral das suas Páginas e da fila de publicações.</p>
      {msg && <div className="alert aviso">{msg}</div>}
      <div className="grid">
        <div className="card"><div className="stat">{data.pages.length}</div><div className="statlabel">Páginas conectadas</div></div>
        <div className="card"><div className="stat">{ag.length}</div><div className="statlabel">Posts agendados</div></div>
        <div className="card"><div className="stat">{pub.length}</div><div className="statlabel">Posts publicados</div></div>
        <div className="card"><div className="stat">{fal.length}</div><div className="statlabel">Posts com falha</div></div>
      </div>
      <div className="card">
        <h2>Robô publicador</h2>
        <p style={{ color: "var(--muted)" }}>O robô roda sozinho a cada 5 minutos (agendador externo — ver Configurações) e publica o que venceu, com os comentários automáticos. Você também pode rodar agora:</p>
        <button className="btn" onClick={runRobot}>Rodar robô agora</button>{" "}
        <a className="btn sec" href="/agendar">+ Agendar post</a>
      </div>
      <div className="card">
        <h2>Próximos posts</h2>
        {ag.length === 0 ? <div className="empty">Nenhum post agendado. Clique em “Agendar Post” para criar o primeiro.</div> : (
          <table><thead><tr><th>Quando</th><th>Página</th><th>Texto</th></tr></thead>
            <tbody>{ag.slice(0, 8).map((p: any) => (
              <tr key={p.id}><td>{fmtDate(p.scheduledAt)}</td><td>{p.pageName}</td><td>{(p.message || "").slice(0, 80) || "(mídia/link)"}</td></tr>
            ))}</tbody></table>
        )}
      </div>
      {data.pages.length === 0 && (
        <div className="alert aviso">Você ainda não conectou nenhuma Página. Vá em <a href="/contas">Contas Conectadas</a> e siga o <a href="/guia">Guia da API Meta</a>.</div>
      )}
    </div>
  );
}
