export const NAV_ITEMS = [
  { href: "/", label: "Tableau de bord", icon: "dashboard", section: "Atelier" },
  { href: "/importer", label: "Importer", icon: "import", section: "Atelier" },
  { href: "/regroupement", label: "Photos à trier", icon: "groups", section: "Atelier" },
  { href: "/publication", label: "À publier", icon: "send", section: "Atelier" },
  { href: "/articles", label: "Articles", icon: "list", section: "Stock" },
  { href: "/rangement", label: "Stock", icon: "box", section: "Stock" },
  { href: "/mesures", label: "Mesures à saisir", icon: "ruler", section: "Stock" },
  { href: "/messages", label: "Messages acheteurs", icon: "chat", section: "Suivi" },
  { href: "/performance", label: "Performance", icon: "chart", section: "Suivi" },
  { href: "/rappels", label: "Rappels", icon: "bell", section: "Suivi" },
  { href: "/bordereaux", label: "Bordereaux", icon: "print", section: "Suivi" },
  { href: "/recettes", label: "Livre des recettes", icon: "euro", section: "Argent" },
  { href: "/lots", label: "Lots fournisseur", icon: "layers", section: "Argent" },
  { href: "/conseils", label: "Conseils", icon: "book", section: "Savoir" },
  { href: "/saisons", label: "Saisons", icon: "calendar", section: "Savoir" },
  { href: "/reglages", label: "Réglages", icon: "settings", section: "Compte" },
] as const;

export type NavIcon = (typeof NAV_ITEMS)[number]["icon"];

/** Pages hors menu : elles ont leur propre fil d'Ariane, et aucune entrée du menu n'est allumée. */
const OTHER_PAGES = [
  { href: "/extension", label: "Extension Vinted", section: "Atelier" },
  { href: "/style", label: "Guide de style", section: "Compte" },
] as const;

function matches(href: string, pathname: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
}

/** Entrée du menu de la page ouverte, ou null pour une page hors menu. */
export function activeNav(pathname: string) {
  if (OTHER_PAGES.some((p) => matches(p.href, pathname))) return null;
  return [...NAV_ITEMS].sort((a, b) => b.href.length - a.href.length).find((n) => matches(n.href, pathname)) ?? NAV_ITEMS[0];
}

/** Rubrique et nom de la page ouverte, pour le fil d'Ariane. */
export function breadcrumbFor(pathname: string): { href: string; label: string; section: string } {
  return OTHER_PAGES.find((p) => matches(p.href, pathname)) ?? activeNav(pathname) ?? NAV_ITEMS[0];
}
