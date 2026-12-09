"use client";
import { useState } from "react";

export default function Login() {
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ senha }) });
    const d = await res.json().catch(() => ({}));
    if (d.ok) location.href = "/";
    else setErro(d.error || "Senha incorreta.");
  }
  return (
    <div style={{ maxWidth: 400, margin: "10vh auto", padding: 20 }}>
      <div className="card">
        <h1>Publix</h1>
        <p className="sub">Suas publicações no automático.</p>
        <p className="sub">Digite a senha do painel para entrar.</p>
        {erro && <div className="alert erro">{erro}</div>}
        <form onSubmit={entrar}>
          <label>Senha do painel</label>
          <input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} autoFocus />
          <button className="btn" style={{ width: "100%" }}>Entrar</button>
        </form>
      </div>
    </div>
  );
}
