import type { MetadataRoute } from "next";

/** Permet d'ajouter Vendia à l'écran d'accueil du téléphone et de l'ouvrir comme une application. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Vendia",
    short_name: "Vendia",
    description: "Gestion de la revente de vêtements : stock, fiches, prix, messages et rappels.",
    lang: "fr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#FEFDF9",
    theme_color: "#FEFDF9",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Articles", url: "/articles", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Publier sur Vinted", short_name: "Publier", url: "/publication", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Rappels", url: "/rappels", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
