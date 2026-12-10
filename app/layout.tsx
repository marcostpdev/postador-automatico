import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import Shell from "@/components/Shell";
import PwaRegister from "@/components/PwaRegister";

// Fonte do painel: geométrica, encorpada — títulos e números nos pesos
// fortes (700/800), texto corrido em 400/500/600.
const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-inter",
  display: "swap",
});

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
// fundo quase preto do tema escuro (#0a0a0f) no escuro. O tema interno do
// Publix é manual (botão sol/lua, salvo no aparelho); a meta acompanha o
// sistema como aproximação para a barra do navegador/app instalado.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#625fff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0f" },
  ],
};

// Aplica o tema (claro/escuro) salvo antes da primeira pintura, sem flash.
const themeInit = "try{var t=localStorage.getItem('publix-theme');if(t==='dark')document.documentElement.dataset.theme='dark';}catch(e){}";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning className={inter.variable}>
      <body>
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
        <Shell>{children}</Shell>
        <PwaRegister />
      </body>
    </html>
  );
}
