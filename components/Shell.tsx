"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

// Menu nos grupos/ordem do SocialSuite:
// PRINCIPAL · PUBLICAÇÕES · GERENCIAR · SISTEMA.
const GROUPS: { title: string; links: [string, string][] }[] = [
  {
    title: "PRINCIPAL",
    links: [
      ["/", "Dashboard"],
      ["/inbox", "Caixa de Entrada"],
    ],
  },
  {
    title: "PUBLICAÇÕES",
    links: [
      ["/agendar", "Agendar Post"],
      ["/fila", "Fila de Posts"],
      ["/calendario", "Calendário"],
      ["/insights", "Insights"],
    ],
  },
  {
    title: "GERENCIAR",
    links: [
      ["/contas", "Contas Conectadas"],
      ["/paginas", "Páginas"],
      ["/respostas", "Central de Respostas"],
      ["/links", "Encurtador de Links"],
      ["/bio", "Link na Bio"],
    ],
  },
  {
    title: "SISTEMA",
    links: [
      ["/guia", "Guia da API Meta"],
      ["/configuracoes", "Configurações"],
    ],
  },
];

export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [ready, setReady] = useState(false);
  // Rotas públicas (sem login e sem menu): login, link na bio e as páginas
  // institucionais exigidas pela Meta (privacidade, termos, exclusão de dados).
  const bare = path.startsWith("/login") || path.startsWith("/minhabio")
    || path.startsWith("/privacidade") || path.startsWith("/termos")
    || path.startsWith("/exclusao-de-dados");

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
        {GROUPS.map((g) => (
          <nav key={g.title} className="navgroup" aria-label={g.title}>
            <div className="navgroup-title">{g.title}</div>
            {g.links.map(([href, label]) => (
              <a key={href} className={`navlink${path === href ? " active" : ""}`} href={href}>{label}</a>
            ))}
          </nav>
        ))}
        <div style={{ marginTop: "auto" }}>
          <div className="sidebar-user">
            <span className="avatarini">M</span>
            <div className="who">
              <strong>Minha conta</strong>
              <span>Postador Automático</span>
            </div>
          </div>
          <div style={{ padding: "10px 8px 0" }}>
            <button className="btn sec small" onClick={async () => { await fetch("/api/auth/logout", { method: "POST" }); location.href = "/login"; }}>Sair</button>
          </div>
        </div>
      </aside>
      <main className="main">{children}</main>
    </div>
  );
}
