import "./globals.css";
import Shell from "@/components/Shell";

export const metadata = {
  title: "Publix",
  description: "Agende e publique nas suas Páginas do Facebook pela API oficial da Meta.",
  manifest: "/manifest.webmanifest",
  themeColor: "#4f39f6",
  icons: {
    icon: "/icons/icon-192.png",
    apple: "/icons/apple-touch-icon.png",
  },
};

// Aplica o tema (claro/escuro) salvo antes da primeira pintura, sem flash.
const themeInit = "try{var t=localStorage.getItem('publix-theme');if(t==='dark')document.documentElement.dataset.theme='dark';}catch(e){}";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
