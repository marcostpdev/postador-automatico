"use client";
import { useEffect, useState } from "react";

export default function MinhaBio() {
  const [data, setData] = useState<any>(null);
  useEffect(() => { fetch("/api/bio?public=1").then((r) => r.json()).then(setData).catch(() => setData({ links: [] })); }, []);
  if (!data) return <div style={{ padding: 40, textAlign: "center" }}>Carregando…</div>;
  const bg = data.colorBg || "#0e0b1e";
  const primary = data.colorPrimary || "#6d28d9";
  return (
    <div style={{ minHeight:"100vh", background:bg, padding:"40px 20px" }}>
      <div style={{ maxWidth: 480, margin: "0 auto", textAlign: "center" }}>
        {data.photo ? <img src={data.photo} alt="" style={{width:96,height:96,borderRadius:"50%",objectFit:"cover"}} /> : null}
        <h1>{data.title || "Meus links"}</h1>
        {data.description && <p style={{ color: "var(--muted)" }}>{data.description}</p>}
        {(data.links || []).length === 0 && <p style={{ color: "var(--muted)" }}>Nenhum link por aqui ainda.</p>}
        {(data.links || []).map((l: any) => (
          <a key={l.id} href={l.url} target="_blank" rel="noreferrer" className="btn" style={{ display: "block", margin: "10px 0", padding: 16, background: primary }}>{l.title}</a>
        ))}
      </div>
    </div>
  );
}
