/**
 * Le menu : une entrée par grand moment du travail. Les pages qui vont ensemble
 * restent à leur adresse, mais partagent une entrée et des onglets en haut
 * de page (`pages`) : on passe de l'une à l'autre en un clic.
 */
export const NAV_ITEMS = [
  { href: "/", label: "Accueil", icon: "dashboard", section: "Atelier", pages: [{ href: "/", label: "Accueil" }] },
  {
    href: "/recherche",
    label: "Trouver des produits",
    icon: "search",
    section: "Atelier",
    pages: [
      { href: "/recherche", label: "Trouver des produits" },
      { href: "/recherche/stock", label: "Suivi du stock" },
    ],
  },
  {
    href: "/importer",
    label: "Importer",
    icon: "import",
    section: "Atelier",
    pages: [
      { href: "/importer", label: "Importer des photos" },
      { href: "/regroupement", label: "Photos à trier" },
    ],
  },
  {
    href: "/articles",
    label: "Articles",
    icon: "list",
    section: "Atelier",
    pages: [
      { href: "/articles", label: "Tous les articles" },
      { href: "/articles/a-completer", label: "À compléter" },
      { href: "/mesures", label: "Mesures" },
      { href: "/rangement", label: "Stock et rangement" },
    ],
  },
  {
    href: "/publication",
    label: "Publier sur Vinted",
    icon: "send",
    section: "Atelier",
    pages: [
      { href: "/publication", label: "À publier" },
      { href: "/publication/modeles", label: "Modèles d’annonce" },
    ],
  },
  {
    href: "/rappels",
    label: "En ligne",
    icon: "bell",
    section: "Suivi",
    pages: [
      { href: "/rappels", label: "À réexaminer" },
      { href: "/performance", label: "Performance" },
    ],
  },
  {
    href: "/bordereaux",
    label: "Ventes et argent",
    icon: "euro",
    section: "Suivi",
    pages: [
      { href: "/bordereaux", label: "Bordereaux" },
      { href: "/recettes", label: "Livre des recettes" },
      { href: "/lots", label: "Lots fournisseur" },
    ],
  },
  {
    href: "/conseils",
    label: "Conseils",
    icon: "book",
    section: "Savoir",
    pages: [
      { href: "/conseils", label: "Fiches conseils" },
      { href: "/saisons", label: "Saisons" },
    ],
  },
  {
    href: "/reglages",
    label: "Réglages",
    icon: "settings",
    section: "Compte",
    pages: [
      { href: "/reglages", label: "Réglages" },
      { href: "/boutiques", label: "Boutiques" },
      { href: "/extension", label: "Extension Vinted" },
    ],
  },
] as const;

export type NavIcon = (typeof NAV_ITEMS)[number]["icon"];

/** Pages hors menu : elles ont leur propre fil d'Ariane, et aucune entrée du menu n'est allumée. */
const OTHER_PAGES = [{ href: "/style", label: "Guide de style", section: "Compte" }] as const;

function matches(href: string, pathname: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
}

type NavItem = (typeof NAV_ITEMS)[number];
type NavPage = NavItem["pages"][number];

/** Page (onglet) la plus précise qui correspond à l'adresse, avec son entrée du menu. */
function find(pathname: string): { item: NavItem; page: NavPage } | null {
  let best: { item: NavItem; page: NavPage } | null = null;
  for (const item of NAV_ITEMS)
    for (const page of item.pages)
      if (matches(page.href, pathname) && (!best || page.href.length > best.page.href.length)) best = { item, page };
  return best;
}

/** Entrée du menu de la page ouverte, ou null pour une page hors menu. */
export function activeNav(pathname: string): NavItem | null {
  if (OTHER_PAGES.some((p) => matches(p.href, pathname))) return null;
  return find(pathname)?.item ?? NAV_ITEMS[0];
}

/** Onglets à afficher en haut de la page ouverte (vide si la rubrique n'a qu'une page). */
export function sectionTabs(pathname: string): { pages: readonly NavPage[]; current: string } | null {
  const hit = find(pathname);
  if (!hit || hit.item.pages.length < 2) return null;
  return { pages: hit.item.pages, current: hit.page.href };
}

/** Rubrique et nom de la page ouverte, pour le fil d'Ariane. */
export function breadcrumbFor(pathname: string): { href: string; label: string; section: string } {
  const other = OTHER_PAGES.find((p) => matches(p.href, pathname));
  if (other) return other;
  const hit = find(pathname);
  if (!hit) return { href: "/", label: "Accueil", section: "Atelier" };
  // Rubrique d'une seule page : « Atelier / Accueil » plutôt que « Accueil / Accueil ».
  return { href: hit.page.href, label: hit.page.label, section: hit.item.pages.length > 1 ? hit.item.label : hit.item.section };
}
