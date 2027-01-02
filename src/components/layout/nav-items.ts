/**
 * Le menu : une entrée par moment du travail. Les pages qui vont ensemble
 * restent à leur adresse, mais partagent une entrée et des onglets en haut
 * de page (`pages`) : on passe de l'une à l'autre en un clic.
 * `interne` : réservé au propriétaire de Vendia, invisible pour les autres comptes.
 * `menu` : « barre » = toujours visible en haut ; « aide » = rangé sous « Conseils et aide » ;
 * « bouton » = le bouton bleu « Importer des photos ».
 */
export const NAV_ITEMS = [
  { href: "/", label: "Accueil", menu: "barre", pages: [{ href: "/", label: "Accueil" }] },
  {
    href: "/recherche",
    label: "Dropshipping",
    interne: true,
    menu: "barre",
    pages: [
      { href: "/recherche", label: "Objets à mettre en vente" },
      { href: "/recherche/prompt", label: "Prompt Gemini" },
      { href: "/recherche/mise-en-vente", label: "Mise en vente" },
      { href: "/recherche/stock", label: "Suivi du stock" },
      { href: "/recherche/parametrage", label: "Paramétrage" },
    ],
  },
  {
    href: "/articles",
    label: "Articles",
    menu: "barre",
    pages: [
      { href: "/articles", label: "Tous les articles" },
      { href: "/articles/a-completer", label: "À compléter" },
      { href: "/mesures", label: "Mesures" },
      { href: "/articles/mannequin", label: "Photos mannequin", interne: true },
    ],
  },
  {
    href: "/publication",
    label: "Vinted",
    menu: "barre",
    pages: [
      { href: "/publication", label: "À publier" },
      { href: "/rappels", label: "À réexaminer" },
      { href: "/publication/modeles", label: "Modèles d’annonce" },
    ],
  },
  {
    href: "/argent",
    label: "Argent",
    interne: true,
    menu: "barre",
    pages: [
      { href: "/argent", label: "En vente et vendus" },
      { href: "/recettes", label: "Livre des recettes" },
    ],
  },
  {
    href: "/conseils",
    label: "Conseils",
    interne: true,
    menu: "aide",
    pages: [
      { href: "/conseils", label: "Fiches conseils" },
      { href: "/saisons", label: "Fiche des saisons" },
    ],
  },
  {
    href: "/reglages",
    label: "Aide et réglages",
    menu: "aide",
    pages: [
      { href: "/reglages", label: "Réglages" },
      { href: "/boutiques", label: "Boutiques" },
      { href: "/extension", label: "Extension Vinted" },
    ],
  },
  {
    href: "/importer",
    label: "Importer",
    menu: "bouton",
    pages: [
      { href: "/importer", label: "Importer des photos" },
      { href: "/regroupement", label: "Photos à trier" },
    ],
  },
] as const;

/** Le menu d'un compte : tout pour le propriétaire, sans les outils internes pour les autres. */
export function navFor(interne: boolean) {
  const visible = (x: object) => interne || !("interne" in x);
  return NAV_ITEMS.filter(visible).map((n) => ({ ...n, pages: (n.pages as readonly NavPage[]).filter(visible) }));
}

/** Pages hors menu : aucune entrée n'est allumée. */
const OTHER_PAGES = ["/style"];

/** Écrans d'une seule scène : pas d'onglets au-dessus. */
const SANS_ONGLETS = ["/articles/finir"];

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
  if (OTHER_PAGES.some((p) => matches(p, pathname))) return null;
  return find(pathname)?.item ?? null;
}

/**
 * Onglets à afficher en haut de la page ouverte : rien si la rubrique n'a qu'une page,
 * ni sur une fiche article (elle a son propre retour).
 */
export function sectionTabs(pathname: string, interne: boolean): { pages: readonly NavPage[]; current: string } | null {
  if (SANS_ONGLETS.includes(pathname) || /^\/articles\/A?[A-Z]+-\d+$/i.test(decodeURIComponent(pathname))) return null;
  const hit = find(pathname);
  const pages = navFor(interne).find((n) => n.href === hit?.item.href)?.pages ?? [];
  if (!hit || pages.length < 2) return null;
  return { pages, current: hit.page.href };
}
