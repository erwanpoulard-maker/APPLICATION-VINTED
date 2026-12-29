import type { ItemStatus } from "@/lib/domain/status";
import type { StockState } from "@/lib/stock/evaluate";
import type { Verdict } from "./equipe";
import type { Cout, Vente } from "./reglages";

/** Les objets du Dropshipping tels que les pages les montrent, et l'étape où chacun en est. Sans accès à la base. */

export type Statut = "nouveau" | "garde" | "ecarte" | "achete";

export interface Objet {
  id: string;
  nom: string;
  rayon: string | null;
  /** Les mots tapés sur Temu pour le trouver. */
  recherche: string | null;
  photo: string | null;
  lien: string | null;
  statut: Statut;
  /** Gemini a déjà rendu une image de sa photo Temu. */
  image: boolean;
  /** false : trouvé, mais pas encore regardé par le trieur. */
  trie: boolean;
  cout: Cout | null;
  ventes: string | null;
  nbVentes: number;
  note: number | null;
  vente: Vente | null;
  /** Ce qu'il vous reste par vente, emballage compris. */
  resteCents: number | null;
  /** Interdit sur Vinted ou copie de marque : on ne le propose pas à la vente. */
  interdit: boolean;
  raison: string | null;
  verdict: { cle: Verdict; phrase: string } | null;
}

export interface Exemplaire {
  id: string;
  code: string;
  titre: string | null;
  statut: ItemStatus;
  prixCents: number | null;
  photos: { id: string; url: string | null; fond: "a_refaire" | "refait" | "preuve" }[];
  /** Ce qu'il manque pour l'envoyer vers Vinted (vide : prêt). */
  manque: string[];
  lienVinted: string | null;
}

export interface EnCours extends Objet {
  /** L'état de l'objet sur Temu. choix : la taille ou la couleur que vous suivez. */
  stock: { etat: StockState; suivi: boolean; verifieLe: string | null; depuis: string | null; probleme: string | null; choix: string | null };
  enMain: number;
  commandes: number;
  /** Vendu depuis cette date, pas encore recommandé. */
  vendu: string | null;
  /** Plus sur Temu, mais vous avez choisi de laisser l'annonce. */
  laisse: boolean;
  /** Images rendues par Gemini à partir de la photo Temu : un aperçu. */
  gemini: { path: string; url: string }[];
  exemplaire: Exemplaire | null;
  /** Le dernier vendu : son texte sert au suivant. */
  dejaVendus: number;
}

const EPUISE = new Set<StockState>(["taille_epuisee", "epuise", "retire"]);
const EN_LIGNE = new Set<ItemStatus>(["publie", "reserve"]);

export const estEpuise = (etat: StockState) => EPUISE.has(etat);

/** Temu ne l'a plus et l'annonce est toujours en ligne. */
export const aRetirer = (o: Pick<EnCours, "stock" | "exemplaire" | "laisse">) => !o.laisse && estEpuise(o.stock.etat) && !!o.exemplaire && EN_LIGNE.has(o.exemplaire.statut);

export type Etape = "retirer" | "recommander" | "attendre" | "photos" | "completer" | "vinted" | "en_ligne" | "fini";

/** La seule chose à faire maintenant pour cet objet. */
export function etapeDe(o: Pick<EnCours, "stock" | "exemplaire" | "laisse" | "enMain" | "commandes" | "vendu" | "dejaVendus">): Etape {
  if (aRetirer(o)) return "retirer";
  const e = o.exemplaire;
  if (e && (EN_LIGNE.has(e.statut) || e.statut === "en_pause")) return "en_ligne";
  if (e && e.photos.length) return e.manque.length ? "completer" : "vinted";
  if (e || o.enMain > 0) return "photos";
  if (o.vendu && !o.commandes) return "recommander";
  if (o.commandes) return "attendre";
  return o.dejaVendus ? "fini" : "photos";
}

/** Ce qu'il faut aux boutons d'un objet. */
export interface Geste {
  id: string;
  nom: string;
  etape: Etape;
  /** La page Temu de l'objet. */
  lien: string | null;
  /** Son annonce sur Vinted ; à défaut, votre dressing. */
  annonce: string | null;
  exacte: boolean;
  commandes: number;
  exemplaire: { id: string; code: string; titre: string | null; prixCents: number | null; img: string | null; manque: string[] } | null;
}
export function gesteDe(o: EnCours, dressing: string | null): Geste {
  const e = o.exemplaire;
  return {
    id: o.id, nom: o.nom, etape: etapeDe(o), lien: o.lien, annonce: e?.lienVinted ?? dressing, exacte: !!e?.lienVinted, commandes: o.commandes,
    exemplaire: e ? { id: e.id, code: e.code, titre: e.titre, prixCents: e.prixCents, img: e.photos[0]?.url ?? null, manque: e.manque } : null,
  };
}

export const ETAPES: Record<Etape, string> = {
  retirer: "À retirer de Vinted",
  recommander: "À recommander sur Temu",
  attendre: "Commandé, en route",
  photos: "Il manque vos photos",
  completer: "Annonce à compléter",
  vinted: "Prêt pour Vinted",
  en_ligne: "En vente sur Vinted",
  fini: "Terminé",
};
/** L'ordre de la page : ce qui presse d'abord, ce qui tourne tout seul à la fin. */
export const ORDRE: Etape[] = ["retirer", "recommander", "vinted", "completer", "photos", "attendre", "en_ligne", "fini"];

/** Les meilleurs d'abord : l'avis de l'équipe, ce qu'il vous reste, puis les plus vendus sur Temu. */
export function classer<T extends Objet>(objets: T[]): T[] {
  const avis = (o: Objet) => (o.interdit ? -2 : o.verdict?.cle === "oui" ? 2 : o.verdict?.cle === "essai" ? 1 : o.verdict?.cle === "non" ? -1 : 0);
  return [...objets].sort((a, b) => avis(b) - avis(a) || (b.resteCents ?? -100_000) - (a.resteCents ?? -100_000) || b.nbVentes - a.nbVentes);
}
