"use client";
import { useEffect } from "react";

// Registra o service worker do PWA (public/sw.js) depois do carregamento.
// Só em produção: em dev o SW atrapalharia o hot-reload. O SW em si é
// conservador — só cacheia o shell estático, nunca /api/ nem páginas.
export default function PwaRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    const register = () => {
      navigator.serviceWorker.register("/sw.js").catch(() => { /* sem SW, o site segue normal */ });
    };
    if (document.readyState === "complete") register();
    else {
      window.addEventListener("load", register);
      return () => window.removeEventListener("load", register);
    }
  }, []);
  return null;
}
