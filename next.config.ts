import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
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
