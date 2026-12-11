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
  return (
    <div key={toast.nonce} className="publix-toast" role="status" aria-live="polite">
      {toast.texto}
    </div>
  );
}
