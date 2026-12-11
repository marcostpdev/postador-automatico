"use client";
import { useEffect, useRef, useState } from "react";
import { TOAST_DURATION_MS, TOAST_EVENT } from "@/lib/toast";

// Dispara o toast de confirmação de qualquer tela, sem bloquear nada.
export function showToast(texto: string) {
  window.dispatchEvent(new CustomEvent(TOAST_EVENT, { detail: texto }));
}

export default function Toast() {
  const [toast, setToast] = useState<{ texto: string; nonce: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    function onToast(e: Event) {
      const texto = (e as CustomEvent<string>).detail;
      if (!texto) return;
      // Toast novo substitui o anterior na hora e reinicia o relógio.
      if (timer.current) clearTimeout(timer.current);
      setToast({ texto, nonce: Date.now() });
      timer.current = setTimeout(() => setToast(null), TOAST_DURATION_MS);
    }
    window.addEventListener(TOAST_EVENT, onToast);
    return () => {
      window.removeEventListener(TOAST_EVENT, onToast);
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  if (!toast) return null;
  // O check vira ícone no degradê do Publix; o texto vai limpo, numa
  // linha reta só (o CSS corta com reticências se não couber).
  const texto = toast.texto.replace(/^✅\s*/, "");
  return (
    <div key={toast.nonce} className="publix-toast" role="status" aria-live="polite">
      <span className="publix-toast-check" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 6 9 17l-5-5" />
        </svg>
      </span>
      <span className="publix-toast-text">{texto}</span>
      <span className="publix-toast-bar" aria-hidden="true" />
    </div>
  );
}
