/** Comment on aime voir ses articles, gardé sur l'appareil. */
export type VueArticles = "tableau" | "vitrine";
export const VUE_COOKIE = "vendia-vue";
export const lireVue = (v: unknown): VueArticles | null => (v === "tableau" || v === "vitrine" ? v : null);

const DERNIERE_LISTE = "vendia-articles-vue";

/** La liste telle qu'on vient de la régler (filtre, tableau ou photos), pour y revenir depuis une fiche. */
export function noterListe(adresse: string) {
  try {
    sessionStorage.setItem(DERNIERE_LISTE, adresse);
  } catch {}
}
/** À n'appeler que dans le navigateur. */
export function derniereListe(): string {
  try {
    const adresse = sessionStorage.getItem(DERNIERE_LISTE);
    if (adresse?.startsWith("/articles")) return adresse;
  } catch {}
  return "/articles";
}

/** Des articles choisis, portés par l'adresse d'une autre page : « ?d=A-0016,A-0017 ». */
export const avecCodes = (page: string, codes: readonly string[]) => `${page}?d=${codes.map(encodeURIComponent).join(",")}`;
export const lireCodes = (d: unknown): string[] => (typeof d === "string" ? d.split(",").filter((c) => /^[A-Z]+-\d+$/i.test(c)).slice(0, 500) : []);
