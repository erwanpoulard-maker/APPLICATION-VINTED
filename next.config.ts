import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // Page d'entrée immersive : un fichier statique, servi sans connexion.
  async rewrites() {
    return [{ source: "/bienvenue", destination: "/bienvenue/index.html" }];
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
