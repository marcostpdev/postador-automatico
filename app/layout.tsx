import "./globals.css";
import Shell from "@/components/Shell";

export const metadata = {
  title: "Postador Automático do Facebook",
  description: "Agende e publique nas suas Páginas do Facebook pela API oficial da Meta.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body><Shell>{children}</Shell></body>
    </html>
  );
}
