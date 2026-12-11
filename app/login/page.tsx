"use client";
import { useState } from "react";
import {
  ArrowRight,
  CalendarClock,
  Eye,
  EyeOff,
  Flag,
  Lock,
  MessageCircle,
} from "lucide-react";

// Tela de senha do meu Publix: identidade própria, escura e tecnológica,
// com a logo e o slogan em destaque. Só o visual muda — o fluxo de login
// (endpoint, erro do servidor, bloqueio por tentativas e destino pós-login)
// é exatamente o mesmo de antes.
const DESTAQUES = [
  { Icone: CalendarClock, texto: "Agendamento automático" },
  { Icone: MessageCircle, texto: "1º comentário junto com o post" },
  { Icone: Flag, texto: "Suas páginas, no seu ritmo" },
];

export default function Login() {
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [mostrar, setMostrar] = useState(false);
  const [entrando, setEntrando] = useState(false);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    if (entrando) return;
    setEntrando(true);
    setErro("");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ senha }),
      });
      const d = await res.json().catch(() => ({}));
      if (d.ok) {
        location.href = "/";
        return;
      }
      setErro(d.error || "Senha incorreta.");
    } catch {
      setErro("Senha incorreta.");
    }
    setEntrando(false);
  }

  return (
    <main className="login-screen">
      <div className="login-glow login-glow-a" aria-hidden="true" />
      <div className="login-glow login-glow-b" aria-hidden="true" />
      <div className="login-grid" aria-hidden="true" />

      <section className="login-wrap">
        <div className="login-hero">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className="login-logo"
            src="/icons/icon-512.png"
            alt="Logo do Publix"
            width={104}
            height={104}
          />
          <span className="login-badge">
            <span className="login-badge-dot" aria-hidden="true" />
            Painel de publicações
          </span>
          <h1 className="login-title">Publix</h1>
          <p className="login-slogan">Suas publicações no automático.</p>
          <ul className="login-highlights">
            {DESTAQUES.map(({ Icone, texto }) => (
              <li key={texto}>
                <Icone size={16} aria-hidden="true" />
                {texto}
              </li>
            ))}
          </ul>
        </div>

        <div className="login-card">
          <h2 className="login-card-title">Bem-vindo de volta</h2>
          <p className="login-card-sub">Digite a senha do painel para entrar.</p>

          {erro && (
            <div className="login-erro" role="alert">
              {erro}
            </div>
          )}

          <form onSubmit={entrar}>
            <label className="login-label" htmlFor="senha-painel">
              Senha do painel
            </label>
            <div className="login-field">
              <Lock size={18} className="login-field-icon" aria-hidden="true" />
              <input
                id="senha-painel"
                type={mostrar ? "text" : "password"}
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                autoFocus
                autoComplete="current-password"
                placeholder="••••••••"
              />
              <button
                type="button"
                className="login-eye"
                onClick={() => setMostrar((m) => !m)}
                aria-label={mostrar ? "Ocultar senha" : "Mostrar senha"}
                tabIndex={-1}
              >
                {mostrar ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>
            </div>
            <button className="login-btn" type="submit" disabled={entrando}>
              {entrando ? "Entrando…" : "Entrar no Publix"}
              {!entrando && <ArrowRight size={19} aria-hidden="true" />}
            </button>
          </form>
        </div>

        <p className="login-foot">Acesso restrito · Publix, suas publicações no automático</p>
      </section>
    </main>
  );
}
