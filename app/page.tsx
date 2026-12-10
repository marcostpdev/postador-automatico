"use client";
import { useEffect, useState } from "react";
import {
  Calendar, CircleCheck, Share2, TriangleAlert, Bot, MessageCircle,
  ArrowUpRight, TrendingUp,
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

  async function load() {
    const [posts, acc, rules] = await Promise.all([api("/api/posts"), api("/api/accounts"), api("/api/rules")]);
    setData({ posts: posts.posts || [], accounts: acc.accounts || [], pages: acc.pages || [], rules: rules.rules || [] });
  }
  useEffect(() => { load(); }, []);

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
      label: d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }),
      pub: data.posts.filter((p: any) => p.status === "publicado" && inRange(p.publishedAt || p.scheduledAt)).length,
      ag: data.posts.filter((p: any) => p.status === "agendado" && inRange(p.scheduledAt)).length,
    });
  }

  // Gráfico de ÁREA igual ao do SocialSuite: área verde (publicados) com
  // linha verde por cima + linha roxa (agendados), curvas suaves, grade
  // tracejada e datas "03 de dez." no eixo X.
  const rawMax = Math.max(1, ...days.map((d) => Math.max(d.pub, d.ag)));
  const niceMax = (() => {
    if (rawMax <= 4) return 4;
    const p = Math.pow(10, Math.floor(Math.log10(rawMax)));
    const n = rawMax / p;
    const s = n <= 1 ? 1 : n <= 1.5 ? 1.5 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 3 ? 3 : n <= 4 ? 4 : n <= 5 ? 5 : n <= 6 ? 6 : n <= 8 ? 8 : 10;
    return s * p;
  })();
  const ticks = [0, niceMax / 4, niceMax / 2, (niceMax * 3) / 4, niceMax];
  const fmtTick = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1).replace(".", ","));
  const W = 720, H = 250, PADL = 46, PADT = 12, PADB = 28;
  const plotW = W - PADL - 10, plotH = H - PADT - PADB;
  const baseY = PADT + plotH;
  const pt = (i: number, v: number) => ({
    x: PADL + (i / (days.length - 1)) * plotW,
    y: PADT + plotH - (v / niceMax) * plotH,
  });
  const smooth = (pts: { x: number; y: number }[]) => {
    if (pts.length < 2) return "";
    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      const c1x = p1.x + (p2.x - p0.x) / 6, c1y = p1.y + (p2.y - p0.y) / 6;
      const c2x = p2.x - (p3.x - p1.x) / 6, c2y = p2.y - (p3.y - p1.y) / 6;
      d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    }
    return d;
  };
  const pubPts = days.map((d, i) => pt(i, d.pub));
  const agPts = days.map((d, i) => pt(i, d.ag));
  const pubLine = smooth(pubPts);
  const pubArea = `${pubLine} L ${pubPts[pubPts.length - 1].x.toFixed(1)} ${baseY} L ${pubPts[0].x.toFixed(1)} ${baseY} Z`;
  const agLine = smooth(agPts);

  return (
    <div>
      <h1>Dashboard</h1>
      <p className="sub">Visão geral da sua operação</p>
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
        <div className="chart-head">
          <span className="chart-iconbox"><TrendingUp size={20} /></span>
          <div>
            <h2 style={{ margin: 0 }}>Atividade recente</h2>
            <p className="chart-sub">7 dias antes e 7 dias depois de hoje</p>
          </div>
          <div className="chart-legend">
            <span><i style={{ background: "#1fbf85" }} />Publicados</span>
            <span><i style={{ background: "#7261f8" }} />Agendados</span>
          </div>
        </div>
        <div className="chart">
          <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", display: "block" }} role="img" aria-label="Gráfico de atividade">
            <defs>
              <linearGradient id="pubFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#1fbf85" stopOpacity="0.38" />
                <stop offset="100%" stopColor="#1fbf85" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            {ticks.map((t, i) => {
              const y = PADT + plotH - (t / niceMax) * plotH;
              return (
                <g key={i}>
                  <line x1={PADL} y1={y} x2={W - 6} y2={y} stroke="var(--border)" strokeDasharray="4 4" />
                  <text x={PADL - 9} y={y + 4} textAnchor="end" fontSize="11" fill="var(--muted)">{fmtTick(t)}</text>
                </g>
              );
            })}
            <path d={pubArea} fill="url(#pubFill)" />
            <path d={pubLine} fill="none" stroke="#1fbf85" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            <path d={agLine} fill="none" stroke="#7261f8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            {days.map((d, i) => (
              i % 4 === 0 ? (
                <text key={i} x={pt(i, 0).x} y={H - 6} textAnchor="middle" fontSize="11" fill="var(--muted)">{d.label}</text>
              ) : null
            ))}
          </svg>
        </div>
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
