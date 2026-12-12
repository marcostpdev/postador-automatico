"use client";
import { useEffect, useState } from "react";
import { isPanelTimeZone, PANEL_TIME_ZONE, TIMEZONE_OPTIONS } from "@/lib/datetime";

const STORAGE_KEY = "publix_timezone";

// Fuso escolhido para digitar horários. O padrão é SEMPRE Brasília, em
// toda abertura de tela: a escolha vale só para aquela tela, nunca fica
// lembrada no navegador. Um fuso lembrado de outro dia fazia o
// reagendamento ser lido em outro fuso, cair como "horário vencido" e
// o lote ficar no horário antigo sem o usuário perceber (2026-12-11:
// digitou 21:15 e o lote continuou 14:15).
export function usePanelTimeZone(): [string, (tz: string) => void] {
  const [tz, setTz] = useState(PANEL_TIME_ZONE);
  useEffect(() => {
    // Limpa a escolha antiga guardada, para ela nunca mais influenciar.
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
  }, []);
  function change(next: string) {
    if (!isPanelTimeZone(next)) return;
    setTz(next);
  }
  return [tz, change];
}

// Reagendar na Fila é sempre em horário de Brasília, igual à exibição.
export function storedPanelTimeZone(): string {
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
