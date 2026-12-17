import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import { GeistMono } from "geist/font/mono";
import "./globals.css";
import { ClickFx } from "@/components/ui/click-fx";

const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-archivo", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Vendia", template: "%s · Vendia" },
  description: "Gestion de la revente de vêtements : photos, articles, prix et rappels.",
  robots: { index: false, follow: false },
  applicationName: "Vendia",
  appleWebApp: { capable: true, title: "Vendia", statusBarStyle: "black" },
  icons: { apple: "/icons/apple-touch-icon.png" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#0B0B0C",
  // Le contenu va jusqu'aux bords arrondis de l'iPhone ; les marges de sécurité sont gérées en CSS.
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning : l’extension Vendia marque <html> (data-pli-extension) avant que React ne prenne la main.
    <html lang="fr" suppressHydrationWarning className={`${archivo.variable} ${GeistMono.variable}`}>
      <body>
        {children}
        <ClickFx />
      </body>
    </html>
  );
}
