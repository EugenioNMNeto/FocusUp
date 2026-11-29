import type { Metadata } from "next";
import { ConnectionStatus } from "@/components/connection-status";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "FocusUp — Seu próximo nível começa agora", template: "%s | FocusUp" },
  description: "Seu espaço de preparação para concursos públicos. Um passo de cada vez.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="pt-BR"><body className="min-h-dvh font-sans antialiased">
    <a href="#conteudo" className="sr-only z-50 rounded-lg bg-card p-4 focus:not-sr-only focus:absolute focus:left-4 focus:top-4">Pular para o conteúdo</a>
    <ConnectionStatus />
    {children}
  </body></html>;
}
