"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import {
  BookOpen, Bot, CalendarDays, ChartColumn, ChevronRight, Flag, Inbox,
  LayoutGrid, Link, LogOut, Settings, Smartphone, Send, SquarePen,
  ListVideo, Users, X, type LucideIcon,
} from "lucide-react";
import TopBar from "@/components/TopBar";
import Toast from "@/components/Toast";

// Menu organizado em grupos, com ícones em todos os itens:
// PRINCIPAL · PUBLICAÇÕES · GERENCIAR · SISTEMA.
const GROUPS: { title: string; links: [string, string, LucideIcon][] }[] = [
  {
    title: "PRINCIPAL",
    links: [
      ["/", "Dashboard", LayoutGrid],
      ["/inbox", "Caixa de Entrada", Inbox],
    ],
  },
  {
    title: "PUBLICAÇÕES",
    links: [
      ["/agendar", "Agendar Post", SquarePen],
      ["/fila", "Fila de Posts", ListVideo],
      ["/calendario", "Calendário", CalendarDays],
      ["/insights", "Insights", ChartColumn],
    ],
  },
  {
    title: "GERENCIAR",
    links: [
      ["/contas", "Contas Conectadas", Users],
      ["/paginas", "Páginas", Flag],
      ["/respostas", "Central de Respostas", Bot],
      ["/links", "Encurtador de Links", Link],
      ["/bio", "Link na Bio", Smartphone],
    ],
  },
  {
    title: "SISTEMA",
    links: [
      ["/guia", "Guia da API Meta", BookOpen],
      ["/configuracoes", "Configurações", Settings],
    ],
  },
];

export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [ready, setReady] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [pubPaused, setPubPaused] = useState(false);
  const [tokenAlerts, setTokenAlerts] = useState<{ name: string; status: string; daysLeft: number | null }[]>([]);
  const [profilePhoto, setProfilePhoto] = useState("");

  // Gaveta mobile: fecha ao trocar de página, no Esc e trava a rolagem do fundo.
  useEffect(() => { setDrawerOpen(false); }, [path]);
  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setDrawerOpen(false); };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [drawerOpen]);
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

  // Faixa de aviso da pausa global + foto de perfil: confere o estado a cada
  // troca de rota (ligar/desligar a pausa ou trocar a foto nas Configurações
  // reflete ao navegar).
  useEffect(() => {
    if (bare) { setPubPaused(false); return; }
    fetch("/api/settings").then((r) => r.json()).then((d) => {
      setPubPaused(!!d.publicationsPaused);
      setProfilePhoto(typeof d.profilePhotoUrl === "string" ? d.profilePhotoUrl : "");
    }).catch(() => {});
    // Aviso de expiração do acesso dos perfis (7 dias ou menos / expirado).
    fetch("/api/accounts/expiry").then((r) => r.json()).then((d) => {
      const alerts = (d.accounts || []).filter((a: any) => a.status === "aviso" || a.status === "expirado");
      setTokenAlerts(alerts);
    }).catch(() => {});
  }, [bare, path]);

  if (bare) return <>{children}</>;
  if (!ready) return <div style={{ padding: 40 }}>Carregando…</div>;
  return (
    <div className="shell">
      {drawerOpen && <div className="drawer-backdrop" onClick={() => setDrawerOpen(false)} aria-hidden="true" />}
      <aside className={`sidebar${drawerOpen ? " open" : ""}`}>
        <button className="drawer-close" type="button" aria-label="Fechar menu" onClick={() => setDrawerOpen(false)}>
          <X size={20} />
        </button>
        <div className="logo">
          <span className="logo-tile"><Send size={19} /><span className="online-dot" aria-hidden="true" /></span>
          <span className="logo-text">Publix<small>Suas publicações no automático.</small></span>
        </div>
        {GROUPS.map((g) => (
          <nav key={g.title} className="navgroup" aria-label={g.title}>
            <div className="navgroup-title">{g.title}</div>
            {g.links.map(([href, label, Icon]) => {
              const active = path === href;
              return (
                <a key={href} className={`navlink${active ? " active" : ""}`} href={href}>
                  <span className="navicon"><Icon size={16} /></span>
                  <span className="navlabel">{label}</span>
                  {active && <ChevronRight size={16} className="navchev" />}
                </a>
              );
            })}
          </nav>
        ))}
        <div className="sidebar-foot">
          <div className="sidebar-user">
            {profilePhoto ? (
              <img className="avatarphoto" src={profilePhoto} alt="Foto de perfil de Marcos Teixeira" />
            ) : (
              <span className="avatarini">M</span>
            )}
            <div className="who">
              <strong>Marcos Teixeira</strong>
              <span>Publix</span>
            </div>
            <button
              className="logoutbtn"
              type="button"
              aria-label="Sair"
              title="Sair"
              onClick={async () => { await fetch("/api/auth/logout", { method: "POST" }); location.href = "/login"; }}
            >
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </aside>
      <div className="content">
        <TopBar onMenu={() => setDrawerOpen(true)} />
        {pubPaused && (
          <div className="paused-banner" role="status">
            ⏸ Publicações pausadas — o robô não vai publicar até você retomar.{" "}
            <a href="/fila">Gerenciar na Fila de Posts</a>
          </div>
        )}
        {tokenAlerts.map((a, i) => (
          <div key={i} className={`token-banner ${a.status === "expirado" ? "expired" : "warning"}`} role="alert">
            {a.status === "expirado"
              ? <>⚠️ O acesso do perfil <strong>{a.name}</strong> já expirou — conecte de novo para continuar publicando.{" "}</>
              : <>⚠️ O acesso do perfil <strong>{a.name}</strong> expira em {a.daysLeft} {a.daysLeft === 1 ? "dia" : "dias"} — conecte de novo antes de vencer.{" "}</>}
            <a href="/contas">Reconectar em Contas Conectadas</a>
          </div>
        ))}
        <main className="main">{children}</main>
      </div>
      <Toast />
    </div>
  );
}
