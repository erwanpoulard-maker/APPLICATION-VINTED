export const NAV_ITEMS = [
  { href: "/", label: "Tableau de bord", icon: "dashboard", section: "Atelier" },
  { href: "/importer", label: "Importer", icon: "import", section: "Atelier" },
  { href: "/regroupement", label: "Photos à trier", icon: "groups", section: "Atelier" },
  { href: "/publication", label: "À publier", icon: "send", section: "Atelier" },
  { href: "/articles", label: "Articles", icon: "list", section: "Stock" },
  { href: "/rangement", label: "Stock", icon: "box", section: "Stock" },
  { href: "/mesures", label: "Mesures à saisir", icon: "ruler", section: "Stock" },
  { href: "/messages", label: "Messages acheteurs", icon: "chat", section: "Suivi" },
  { href: "/rappels", label: "Rappels", icon: "bell", section: "Suivi" },
  { href: "/bordereaux", label: "Bordereaux", icon: "print", section: "Suivi" },
  { href: "/recettes", label: "Livre des recettes", icon: "euro", section: "Argent" },
  { href: "/lots", label: "Lots fournisseur", icon: "layers", section: "Argent" },
  { href: "/conseils", label: "Conseils", icon: "book", section: "Savoir" },
  { href: "/saisons", label: "Saisons", icon: "calendar", section: "Savoir" },
  { href: "/reglages", label: "Réglages", icon: "settings", section: "Compte" },
] as const;

export type NavIcon = (typeof NAV_ITEMS)[number]["icon"];

export function activeNav(pathname: string) {
  return (
    [...NAV_ITEMS]
      .sort((a, b) => b.href.length - a.href.length)
      .find((n) => (n.href === "/" ? pathname === "/" : pathname === n.href || pathname.startsWith(n.href + "/"))) ?? NAV_ITEMS[0]
  );
}
