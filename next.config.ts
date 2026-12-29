import type { NextConfig } from "next";
import { securityHeaders } from "./src/lib/security/headers";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // Page d'entrée immersive : un fichier statique, servi sans connexion.
  async rewrites() {
    return [{ source: "/bienvenue", destination: "/bienvenue/index.html" }];
  },
  // Les pages retirées mènent à celle qui les remplace.
  async redirects() {
    return [
      { source: "/rangement", has: [{ type: "query", key: "vue", value: "a_expedier" }], destination: "/articles?etape=vendu", permanent: false },
      { source: "/rangement", destination: "/articles", permanent: false },
      { source: "/performance", destination: "/rappels", permanent: false },
      { source: "/lots", destination: "/argent", permanent: false },
      { source: "/bordereaux", destination: "/articles?etape=vendu", permanent: false },
    ];
  },
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NODE_ENV === "development") }];
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  experimental: {
    // Les photos sont compressées dans le navigateur : ~300 Ko par envoi suffisent largement.
    serverActions: { bodySizeLimit: "2mb" },
  },
};

export default nextConfig;
