"use client";
import { useEffect, useState } from "react";

export default function MinhaBio() {
  const [data, setData] = useState<any>(null);
  useEffect(() => { fetch("/api/bio?public=1").then((r) => r.json()).then(setData).catch(() => setData({ links: [] })); }, []);
  if (!data) return <div style={{ padding: 40, textAlign: "center" }}>Carregando…</div>;
  return (
    <div style={{ maxWidth: 480, margin: "0 auto", padding: "40px 20px", textAlign: "center" }}>
      <h1>{data.title || "Meus links"}</h1>
      {data.description && <p style={{ color: "var(--muted)" }}>{data.description}</p>}
      {(data.links || []).length === 0 && <p style={{ color: "var(--muted)" }}>Nenhum link por aqui ainda.</p>}
      {(data.links || []).map((l: any) => (
        <a key={l.id} href={l.url} target="_blank" rel="noreferrer" className="btn" style={{ display: "block", margin: "10px 0", padding: 16 }}>{l.title}</a>
      ))}
    </div>
  );
}
