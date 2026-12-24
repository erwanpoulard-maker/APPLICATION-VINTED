import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

const texte = localFont({
  src: "./fonts/special-gothic.woff2",
  variable: "--font-texte",
  weight: "400 700",
  declarations: [{ prop: "font-stretch", value: "75% 100%" }],
  display: "swap",
});
const affiche = localFont({ src: "./fonts/special-gothic-expanded-one.woff2", variable: "--font-affiche", weight: "400", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Vendia", template: "%s · Vendia" },
  description: "Gestion de la revente de vêtements : photos, articles, prix et rappels.",
  robots: { index: false, follow: false },
  applicationName: "Vendia",
  appleWebApp: { capable: true, title: "Vendia", statusBarStyle: "default" },
  icons: { apple: "/icons/apple-touch-icon.png" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#FFFFFF",
  // Le contenu va jusqu'aux bords arrondis de l'iPhone ; les marges de sécurité sont gérées en CSS.
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning : l’extension Vendia marque <html> (data-pli-extension) avant que React ne prenne la main.
    <html lang="fr" suppressHydrationWarning className={`${texte.variable} ${affiche.variable}`}>
      <body>{children}</body>
    </html>
  );
}
