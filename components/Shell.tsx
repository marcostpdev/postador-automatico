"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

const LINKS: [string, string][] = [
  ["/", "Dashboard"],
  ["/agendar", "Agendar Post"],
  ["/fila", "Fila de Posts"],
  ["/calendario", "Calendário"],
  ["/contas", "Contas Conectadas"],
  ["/paginas", "Páginas e Conjuntos"],
  ["/inbox", "Caixa de Entrada"],
  ["/respostas", "Central de Respostas"],
  ["/links", "Encurtador de Links"],
  ["/bio", "Link na Bio"],
  ["/insights", "Insights"],
  ["/guia", "Guia da API Meta"],
  ["/configuracoes", "Configurações"],
];

export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [ready, setReady] = useState(false);
  const bare = path.startsWith("/login") || path.startsWith("/minhabio");

  useEffect(() => {
    if (bare) { setReady(true); return; }
    fetch("/api/auth/me").then((r) => r.json()).then((d) => {
      if (d.authEnabled && !d.authenticated) { location.href = "/login"; return; }
      setReady(true);
    }).catch(() => setReady(true));
  }, [bare]);

  if (bare) return <>{children}</>;
  if (!ready) return <div style={{ padding: 40 }}>Carregando…</div>;
  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="logo">Postador Automático<small>do Facebook · suas Páginas, suas regras</small></div>
        {LINKS.map(([href, label]) => (
          <a key={href} className="navlink" href={href} style={path === href ? { background: "var(--card2)", fontWeight: 700 } : undefined}>{label}</a>
        ))}
        <div style={{ marginTop: "auto" }}>
          <button className="btn sec small" onClick={async () => { await fetch("/api/auth/logout", { method: "POST" }); location.href = "/login"; }}>Sair</button>
        </div>
      </aside>
      <main className="main">{children}</main>
    </div>
  );
}
