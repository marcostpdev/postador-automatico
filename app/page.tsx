"use client";
import { useEffect, useState } from "react";
import {
  Calendar, CircleCheck, Share2, TriangleAlert, Bot, MessageCircle,
  ArrowUpRight,
} from "lucide-react";
import { api, fmtDate } from "@/components/api";
import { computeDashboardStats } from "@/lib/dashboard";

function StatCard({ href, tone, icon: Icon, label, value, children }: {
  href: string;
  tone: string;
  icon: React.ElementType;
  label: string;
  value: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <a href={href} className={`statcard ${tone}`}>
      <div className="statcard-top">
        <span className="statcard-label">{label}</span>
        <span className="statcard-icon"><Icon size={20} strokeWidth={2.2} /></span>
      </div>
      <div className="statcard-value">{value}</div>
      <div className="statcard-support">{children}</div>
    </a>
  );
}

export default function Dashboard() {
  const [data, setData] = useState<any>(null);
  const [msg, setMsg] = useState("");

  async function load() {
    const [posts, acc, rules] = await Promise.all([api("/api/posts"), api("/api/accounts"), api("/api/rules")]);
    setData({ posts: posts.posts || [], accounts: acc.accounts || [], pages: acc.pages || [], rules: rules.rules || [] });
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
  const stats = computeDashboardStats({ posts: data.posts, pages: data.pages, rules: data.rules });

  // Gráfico 15 dias: -7..+7
  const days: { label: string; pub: number; ag: number }[] = [];
  const today = new Date(); today.setHours(0,0,0,0);
  for (let off = -7; off <= 7; off++) {
    const d = new Date(today); d.setDate(d.getDate() + off);
    const next = new Date(d); next.setDate(next.getDate() + 1);
    const inRange = (dt: any) => { if (!dt) return false; const t = new Date(dt); return t >= d && t < next; };
    days.push({
      label: d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }),
      pub: data.posts.filter((p: any) => p.status === "publicado" && inRange(p.publishedAt || p.scheduledAt)).length,
      ag: data.posts.filter((p: any) => p.status === "agendado" && inRange(p.scheduledAt)).length,
    });
  }
  const maxV = Math.max(1, ...days.map(d => Math.max(d.pub, d.ag)));
  const W = 720, H = 180, bw = W / days.length;

  return (
    <div>
      <h1>Dashboard</h1>
      <p className="sub">Visão geral da sua operação</p>
      {msg && <div className="alert aviso">{msg}</div>}
      <div className="dash-grid4">
        <StatCard href="/fila" tone="lilas" icon={Calendar} label="POSTS NA FILA" value={stats.postsNaFila}>
          Aguardando publicação
        </StatCard>
        <StatCard href="/fila" tone="menta" icon={CircleCheck} label="TAXA DE SUCESSO" value={stats.taxaTexto}>
          Dos posts processados
          {stats.taxaSelo && (
            <span className={`taxa-selo ${stats.taxaSelo.tone}`}>
              <ArrowUpRight size={12} strokeWidth={2.6} /> {stats.taxaSelo.label}
            </span>
          )}
        </StatCard>
        <StatCard href="/contas" tone="azul" icon={Share2} label="PÁGINAS CONECTADAS" value={stats.paginasConectadas}>
          Facebook
        </StatCard>
        <StatCard href="/fila" tone="neutro" icon={TriangleAlert} label="FALHAS RECENTES" value={stats.falhas}>
          {stats.falhasApoio}
        </StatCard>
      </div>
      <div className="dash-grid2">
        <StatCard href="/respostas" tone="dms" icon={Bot} label="DMS AUTOMÁTICAS" value={stats.dmsAutomaticas}>
          Mensagens enviadas automaticamente
        </StatCard>
        <StatCard href="/respostas" tone="rosa" icon={MessageCircle} label="RESPOSTAS AUTOMÁTICAS" value={stats.respostasAutomaticas}>
          Comentários respondidos automaticamente
        </StatCard>
      </div>
      <div className="card" style={{ marginTop: 16 }}>
        <h2>Atividade recente — 7 dias antes e depois</h2>
        <div className="chart">
          <div className="row" style={{ marginBottom: 8 }}>
            <span><span style={{ display:"inline-block", width:12, height:12, background:"var(--ok)", borderRadius:3, marginRight:6 }} />Publicados</span>
            <span><span style={{ display:"inline-block", width:12, height:12, background:"var(--primary)", borderRadius:3, marginRight:6 }} />Agendados</span>
          </div>
          <svg viewBox={`0 0 ${W} ${H + 28}`} style={{ width: "100%", height: "auto" }} role="img" aria-label="Gráfico de atividade">
            {days.map((d, i) => {
              const pubH = (d.pub / maxV) * H, agH = (d.ag / maxV) * H;
              const x = i * bw;
              return (
                <g key={i}>
                  <rect x={x + bw*0.12} y={H - pubH} width={bw*0.34} height={pubH} fill="var(--ok)" rx={3} />
                  <rect x={x + bw*0.54} y={H - agH} width={bw*0.34} height={agH} fill="var(--primary)" rx={3} />
                  {(d.pub>0) && <text x={x + bw*0.29} y={H - pubH - 4} textAnchor="middle" fontSize="10" fill="var(--text)">{d.pub}</text>}
                  {(d.ag>0) && <text x={x + bw*0.71} y={H - agH - 4} textAnchor="middle" fontSize="10" fill="var(--text)">{d.ag}</text>}
                  <text x={x + bw/2} y={H + 16} textAnchor="middle" fontSize="9" fill="var(--muted)">{d.label}</text>
                </g>
              );
            })}
            <line x1={0} y1={H} x2={W} y2={H} stroke="var(--border)" />
          </svg>
        </div>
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
            <tbody>{[...ag].sort((a:any,b:any)=>new Date(a.scheduledAt).getTime()-new Date(b.scheduledAt).getTime()).slice(0, 8).map((p: any) => (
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
