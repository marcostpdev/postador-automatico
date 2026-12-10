"use client";
import { useEffect, useRef, useState } from "react";
import { Bell, BellRing, Check, ChevronDown, Download, Globe, Menu, Moon, MoreVertical, Share, Sun, X } from "lucide-react";

// Barra superior: Instalar app (PWA), Ativar avisos
// (notificações do navegador), seletor PT (só PT-BR) e alternância de tema.
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
};

function detectStandalone() {
  if (typeof window === "undefined") return false;
  return window.matchMedia?.("(display-mode: standalone)").matches
    || (window.navigator as unknown as { standalone?: boolean }).standalone === true;
}

function detectIOS() {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent;
  return /iphone|ipad|ipod/i.test(ua)
    || (window.navigator.platform === "MacIntel" && window.navigator.maxTouchPoints > 1);
}

export default function TopBar({ onMenu }: { onMenu?: () => void }) {
  const [installEvt, setInstallEvt] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [notif, setNotif] = useState<string>("default");
  const [dark, setDark] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const langRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Instalação PWA: guarda o prompt nativo quando o navegador oferece
    // (Android/Chrome). No iPhone o Safari nunca dispara esse evento —
    // nesse caso o botão abre as instruções manuais.
    const onPrompt = (e: Event) => { e.preventDefault(); setInstallEvt(e as InstallPromptEvent); };
    const onInstalled = () => { setInstalled(true); setInstallEvt(null); setHelpOpen(false); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    setInstalled(detectStandalone());
    setIsIOS(detectIOS());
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
    if (installEvt) {
      await installEvt.prompt();
      const choice = await installEvt.userChoice.catch(() => null);
      if (choice?.outcome === "accepted") setInstallEvt(null);
    } else {
      // Sem prompt nativo (iPhone ou Android sem oferta): mostra o passo a passo.
      setHelpOpen(true);
    }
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
      {onMenu && (
        <button className="hambtn" onClick={onMenu} type="button" aria-label="Abrir menu">
          <Menu size={22} />
        </button>
      )}
      {!installed && (
        <button className="topbtn install" onClick={install} type="button">
          <Download size={16} /> <span className="topbtn-label">Instalar app</span>
        </button>
      )}
      <button
        className="topbtn alerts"
        onClick={enableNotifs}
        type="button"
        title={notif === "denied" ? "As notificações estão bloqueadas nas configurações do navegador." : undefined}
      >
        {notif === "granted" ? <BellRing size={16} /> : <Bell size={16} />}
        <span className="topbtn-label">{notif === "granted" ? "Avisos ativos" : "Ativar avisos"}</span>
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

      {helpOpen && (
        <div className="modal-backdrop" onClick={() => setHelpOpen(false)}>
          <div className="modal install-help" role="dialog" aria-modal="true" aria-label="Como instalar o Publix" onClick={(e) => e.stopPropagation()}>
            <div className="install-help-head">
              <h3>Instalar o Publix no celular</h3>
              <button className="install-help-close" onClick={() => setHelpOpen(false)} type="button" aria-label="Fechar">
                <X size={18} />
              </button>
            </div>
            {isIOS ? (
              <>
                <p className="helptext">No iPhone a instalação é feita pelo Safari, em três toques:</p>
                <ol className="install-steps">
                  <li><Share size={17} /> Toque em <strong>Compartilhar</strong> (o quadrado com a seta pra cima, na barra do Safari).</li>
                  <li><Download size={17} /> Role a lista e toque em <strong>“Adicionar à Tela de Início”</strong>.</li>
                  <li><Check size={17} /> Toque em <strong>“Adicionar”</strong> — o Publix vira um ícone na sua tela, igual a um app.</li>
                </ol>
                <p className="helptext">Se você estiver em outro navegador, abra este endereço no Safari e repita os passos.</p>
              </>
            ) : (
              <>
                <p className="helptext">Para instalar o Publix como aplicativo:</p>
                <ol className="install-steps">
                  <li><MoreVertical size={17} /> Toque no menu <strong>⋮</strong> do navegador (canto superior).</li>
                  <li><Download size={17} /> Toque em <strong>“Instalar app”</strong> ou <strong>“Adicionar à tela inicial”</strong>.</li>
                  <li><Check size={17} /> Confirme em <strong>“Instalar”</strong> — o Publix vira um ícone na sua tela, igual a um app.</li>
                </ol>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
