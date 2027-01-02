import { resolveCategory } from "@/lib/catalog/vinted";
import { VUES_PREUVE } from "./gemini-format";

/** Photos mannequin : ce qui part à Gemini, sans dépendance au serveur ni au navigateur (testé tel quel). */

export const PROMPT_MANNEQUIN = `Voici les photos d'un même vêtement : l'avant, puis l'arrière.

Crée une seule photo réaliste, en pied, d'un mannequin adulte fictif qui porte exactement ce vêtement, vu de face, debout, sur un fond clair et uni.

Le vêtement doit rester identique : même couleur, même délavage, mêmes coutures, poches, boutons, logos et étiquettes, et mêmes traces d'usure. N'ajoute rien, n'efface rien, n'embellis rien.

Respecte les mesures données ci-dessous pour la coupe, la largeur des jambes et la longueur. Le reste de la tenue est simple et uni, sans marque.`;

export interface FicheMannequin {
  categoryKey: string | null;
  marque: string | null;
  taille: string | null;
  couleur: string | null;
  /** Dans l'ordre de la fiche : « Tour de taille », 41. */
  mesures: { label: string; cm: number }[];
}

const ENFANT = /^e\.(filles|garcons)\.(vetements_d_exterieur|pulls_sweats|chemises_et_t_shirts|pantalons_et_shorts)(\.(?!leggings|shorts)|$)/;

/** Dans les mots du skill : « homme », « femme », « enfant homme », « enfant femme ». */
const genre = (key: string) => (key.startsWith("e.") ? `enfant ${key.startsWith("e.garcons") ? "homme" : "femme"}` : `${key.startsWith("h.") ? "homme" : "femme"} adulte`);

/** Pourquoi pas de mannequin pour cet article ; null quand c'est possible. */
export function sansMannequin(categoryKey: string | null): string | null {
  const key = resolveCategory(categoryKey)?.key;
  if (!key) return "Choisissez d’abord sa catégorie.";
  // Enfants : les hauts, vestes et pantalons d'une photo de catalogue, comme dans le skill. Le reste garde ses vraies photos.
  if (key.startsWith("e.")) return ENFANT.test(key) ? null : "Pas de mannequin pour ce vêtement.";
  if (!/^[fh]\.vet(\.|$)/.test(key)) return "Seulement pour les vêtements.";
  if (/\.(lingerie|sous_vetements|pyjamas)|^[fh]\.vet\.(?!sport).*maillots/.test(key)) return "Pas de mannequin pour la lingerie, les pyjamas, les sous-vêtements et les maillots de bain.";
  return null;
}

/**
 * Sur un pantalon long, un « entrejambe » de 24 cm est la hauteur de la ceinture à l'entrejambe, pas la longueur
 * intérieure de la jambe : sans le dire, Gemini dessinerait un pantalon très court.
 */
function mesuresClaires(mesures: FicheMannequin["mesures"]): FicheMannequin["mesures"] {
  const longueur = mesures.find((m) => m.label === "Longueur")?.cm ?? 0;
  return mesures.flatMap((m) => {
    if (m.label !== "Entrejambe" || longueur < 80 || m.cm > longueur * 0.45) return [m];
    return [
      { label: "Entrejambe / fourche (de la ceinture à l'entrejambe)", cm: m.cm },
      { label: "Longueur intérieure de la jambe, environ", cm: Math.round(longueur - m.cm) },
    ];
  });
}

/** Votre prompt mot pour mot, puis ce que la fiche sait du vêtement. */
export function texteMannequin(prompt: string, f: FicheMannequin): string {
  const cat = resolveCategory(f.categoryKey);
  const cm = (n: number) => `${String(n).replace(".", ",")} cm`;
  const lignes = [
    cat ? `Vêtement : ${cat.labels.at(-1)}` : null,
    cat ? `Genre / catégorie : ${genre(cat.key)}` : null,
    f.marque ? `Marque : ${f.marque}` : null,
    f.couleur ? `Couleur : ${f.couleur}` : null,
    f.taille ? `Taille : ${f.taille}` : null,
    ...mesuresClaires(f.mesures).map((m) => `${m.label} : ${cm(m.cm)}`),
  ].filter(Boolean);
  return lignes.length ? `${prompt.trimEnd()}\n\nCe vêtement (mesures prises à plat) :\n${lignes.map((l) => `- ${l}`).join("\n")}` : prompt;
}

interface Vue {
  id: string;
  view: string | null;
}

/** Les photos qu'on peut montrer à Gemini : le vêtement seul. Ni étiquette, ni défaut, ni mesure, ni photo portée par quelqu'un. */
export const photosUtiles = <P extends Vue>(photos: P[]): P[] => photos.filter((p) => !VUES_PREUVE.has(p.view ?? "") && p.view !== "porte");

/** L'avant et l'arrière, devinés d'après les vues notées à l'import ; sinon les deux premières photos.
 * Une photo sans vue parmi d'autres qui en ont une a été ajoutée à la main (souvent déjà portée) : elle n'est pas choisie d'office. */
export function avantArriere(photos: Vue[]): { avant: string | null; arriere: string | null } {
  const connues = photos.some((p) => p.view !== null);
  const utiles = photosUtiles(photos).filter((p) => !connues || p.view !== null);
  const avant = utiles.find((p) => p.view === "ensemble") ?? utiles.find((p) => p.view !== "dos") ?? null;
  const arriere = utiles.find((p) => p.view === "dos" && p !== avant) ?? utiles.find((p) => p !== avant && (p.view === "ensemble" || p.view === null)) ?? null;
  return { avant: avant?.id ?? null, arriere: arriere?.id ?? null };
}

/** Les vues notées à l'import ne disent pas si le vêtement est plié ou porté : dès deux photos, Vendia les regarde. */
export const aRegarder = (photos: Vue[]): boolean => photos.length > 1;

/** Demandé depuis le téléphone : le PC s'en charge dès que Vendia y est ouvert. Gardé à côté des aperçus. */
export interface Demande {
  demande: true;
  at: string;
  /** L'avant, puis l'arrière. */
  photos: string[];
  /** Quand le PC l'a prise. */
  pris: string | null;
  rate: boolean;
}
export function lireDemande(raw: unknown): Demande | null {
  const r = (Array.isArray(raw) ? raw : []).find((x) => x && typeof x === "object" && (x as Demande).demande === true) as Partial<Demande> | undefined;
  if (!r) return null;
  return {
    demande: true,
    at: typeof r.at === "string" ? r.at : "",
    photos: Array.isArray(r.photos) ? r.photos.filter((p): p is string => typeof p === "string").slice(0, 2) : [],
    pris: typeof r.pris === "string" ? r.pris : null,
    rate: r.rate === true,
  };
}

/** L'aperçu gardé avec l'article, relu sans croire à sa forme. */
export interface Apercu {
  /** Aussi l'identifiant de la photo, une fois dans l'annonce. */
  id: string;
  path: string;
  thumb: string;
  /** Le même pour la face et le dos rendus ensemble. */
  at: string;
  /** Ce que le contrôle a vu de différent ; null : le contrôle n'a pas abouti. */
  differences: string[] | null;
}
/** La face, puis le dos. Une image seule, gardée par une version d'avant, est relue aussi. */
export const lireApercus = (raw: unknown): Apercu[] => (Array.isArray(raw) ? raw : [raw]).flatMap((a) => lireApercu(a) ?? []).slice(0, 2);

function lireApercu(raw: unknown): Apercu | null {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const { id, path, thumb, at, differences } = r;
  if (typeof id !== "string" || typeof path !== "string" || typeof thumb !== "string") return null;
  return { id, path, thumb, at: typeof at === "string" ? at : "", differences: Array.isArray(differences) ? differences.filter((d): d is string => typeof d === "string") : null };
}
