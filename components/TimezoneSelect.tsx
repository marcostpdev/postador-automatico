"use client";
import { useEffect, useState } from "react";
import { isPanelTimeZone, PANEL_TIME_ZONE, TIMEZONE_OPTIONS } from "@/lib/datetime";

const STORAGE_KEY = "publix_timezone";

// Fuso escolhido para digitar horários. O padrão é sempre Brasília; a
// última escolha fica lembrada neste navegador.
export function usePanelTimeZone(): [string, (tz: string) => void] {
  const [tz, setTz] = useState(PANEL_TIME_ZONE);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (isPanelTimeZone(saved)) setTz(saved);
    } catch { /* ignore */ }
  }, []);
  function change(next: string) {
    if (!isPanelTimeZone(next)) return;
    setTz(next);
    try { localStorage.setItem(STORAGE_KEY, next); } catch { /* ignore */ }
  }
  return [tz, change];
}

export function storedPanelTimeZone(): string {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (isPanelTimeZone(saved)) return saved;
  } catch { /* ignore */ }
  return PANEL_TIME_ZONE;
}

export default function TimezoneSelect({ value, onChange }: { value: string; onChange: (tz: string) => void }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label="Fuso horário"
      title="Fuso horário do horário digitado. A fila mostra sempre em horário de Brasília."
      style={{ width: "auto", maxWidth: "100%", margin: 0, fontSize: 13, padding: "6px 8px" }}
    >
      {TIMEZONE_OPTIONS.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  );
}
