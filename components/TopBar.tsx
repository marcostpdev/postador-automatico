"use client";
import { useEffect, useRef, useState } from "react";
import { Bell, BellRing, Check, ChevronDown, Download, Globe, Moon, Sun } from "lucide-react";

// Barra superior igual à do SocialSuite: Instalar app (PWA), Ativar avisos
// (notificações do navegador), seletor PT (só PT-BR) e alternância de tema.
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
};

export default function TopBar() {
  const [installEvt, setInstallEvt] = useState<InstallPromptEvent | null>(null);
  const [notif, setNotif] = useState<string>("default");
  const [dark, setDark] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const langRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Instalação PWA: o botão só aparece quando o navegador oferece o prompt.
    const onPrompt = (e: Event) => { e.preventDefault(); setInstallEvt(e as InstallPromptEvent); };
    const onInstalled = () => setInstallEvt(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    if (window.matchMedia?.("(display-mode: standalone)").matches) setInstallEvt(null);
    if ("Notification" in window) setNotif(Notification.permission);
    setDark(document.documentElement.dataset.theme === "dark");
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  useEffect(() => {
    if (!langOpen) return;
    const onClick = (e: MouseEvent) => {
      if (langRef.current && !langRef.current.contains(e.target as Node)) setLangOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [langOpen]);

  async function install() {
    if (!installEvt) return;
    await installEvt.prompt();
    const choice = await installEvt.userChoice.catch(() => null);
    if (choice?.outcome === "accepted") setInstallEvt(null);
  }

  async function enableNotifs() {
    if (!("Notification" in window)) return;
    if (Notification.permission === "default") {
      const p = await Notification.requestPermission().catch(() => Notification.permission);
      setNotif(p);
    }
  }

  function toggleTheme() {
    const next = !dark;
    setDark(next);
    if (next) document.documentElement.dataset.theme = "dark";
    else delete document.documentElement.dataset.theme;
    try { localStorage.setItem("publix-theme", next ? "dark" : "light"); } catch { /* sem storage */ }
  }

  return (
    <header className="topbar">
      {installEvt && (
        <button className="topbtn install" onClick={install} type="button">
          <Download size={16} /> Instalar app
        </button>
      )}
      <button
        className="topbtn alerts"
        onClick={enableNotifs}
        type="button"
        title={notif === "denied" ? "As notificações estão bloqueadas nas configurações do navegador." : undefined}
      >
        {notif === "granted" ? <BellRing size={16} /> : <Bell size={16} />}
        {notif === "granted" ? "Avisos ativos" : "Ativar avisos"}
      </button>
      <div className="langwrap" ref={langRef}>
        <button className="topbtn lang" onClick={() => setLangOpen((v) => !v)} type="button" aria-haspopup="true" aria-expanded={langOpen}>
          <Globe size={16} /> PT <ChevronDown size={14} />
        </button>
        {langOpen && (
          <div className="langmenu" role="menu">
            <button className="langitem" onClick={() => setLangOpen(false)} type="button">
              <span>Português (Brasil)</span> <Check size={15} />
            </button>
          </div>
        )}
      </div>
      <button className="themebtn" onClick={toggleTheme} type="button" aria-label={dark ? "Mudar para tema claro" : "Mudar para tema escuro"}>
        {dark ? <Moon size={18} /> : <Sun size={18} />}
      </button>
    </header>
  );
}
