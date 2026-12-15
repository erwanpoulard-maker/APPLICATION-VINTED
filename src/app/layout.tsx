import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Pli", template: "%s · Pli" },
  description: "Gestion de la revente de vêtements : photos, articles, prix et rappels.",
  robots: { index: false, follow: false },
  applicationName: "Pli",
  appleWebApp: { capable: true, title: "Pli", statusBarStyle: "black" },
  icons: { apple: "/icons/apple-touch-icon.png" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#0F1A15",
  // Le contenu va jusqu'aux bords arrondis de l'iPhone ; les marges de sécurité sont gérées en CSS.
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning : l’extension Pli marque <html> (data-pli-extension) avant que React ne prenne la main.
    <html lang="fr" suppressHydrationWarning className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
