import type { Metadata, Viewport } from "next";
import "./globals.css";
import Shell from "@/components/Shell";
import PwaRegister from "@/components/PwaRegister";

export const metadata: Metadata = {
  title: "Publix",
  description: "Suas publicações no automático.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: "/icons/icon-192.png",
    apple: "/icons/apple-touch-icon.png",
  },
  // iPhone/Safari: metas para o app instalado na Tela de Início
  // (apple-mobile-web-app-capable, -title e -status-bar-style).
  appleWebApp: {
    capable: true,
    title: "Publix",
    statusBarStyle: "default",
  },
};

// theme-color por esquema de cor do SISTEMA: roxo da marca no claro e o
// roxo bem escuro do menu (#1b1633) no escuro. O tema interno do Publix é
// manual (botão sol/lua, salvo no aparelho); a meta acompanha o sistema
// como aproximação para a barra do navegador/app instalado.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#4f39f6" },
    { media: "(prefers-color-scheme: dark)", color: "#1b1633" },
  ],
};

// Aplica o tema (claro/escuro) salvo antes da primeira pintura, sem flash.
const themeInit = "try{var t=localStorage.getItem('publix-theme');if(t==='dark')document.documentElement.dataset.theme='dark';}catch(e){}";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
        <Shell>{children}</Shell>
        <PwaRegister />
      </body>
    </html>
  );
}
