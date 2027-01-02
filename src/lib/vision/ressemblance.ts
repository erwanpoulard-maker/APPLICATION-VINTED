import type { GarmentInfo } from "./types";

/**
 * Deux descriptions montrent-elles le même vêtement ?
 *
 * Constaté sur de vraies séances : l'IA ne décrit jamais deux photos avec les
 * mêmes mots. Le même cardigan torsadé est « marine » plié et « bleu » déplié,
 * un gilet devient un cardigan. Comparer mot à mot coupait donc le vêtement en
 * deux. Ici on compare des familles, et ce qui ne change pas avec la lumière
 * (torsades, rayures, logo…) compte plus que la nuance.
 */

const nu = (s: string | null | undefined) =>
  (s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’'-]/g, " ");
const serre = (s: string) => nu(s).replace(/[^a-z0-9]/g, "");

// ---------------------------------------------------------------------------
// Le type
// ---------------------------------------------------------------------------

/** L'ordre compte : « veste en jean » est une veste, « short de bain » est un maillot. */
const FAMILLES: [string, RegExp][] = [
  ["bain", /\bbain\b|bikini|soutien|\bstring|culotte|brassiere|lingerie|nuisette|pyjama|\bbody\b|boxer|calecon/],
  ["robe", /\brobe|combinaison|combishort|salopette/],
  ["jupe", /\bjupe/],
  ["veste", /veste|manteau|blouson|doudoune|parka|trench|blazer|caban|coupe vent|impermeable|sans manches/],
  ["maille", /\bpull|gilet|cardigan|sweat|hoodie|polaire|chandail|tricot|maille/],
  ["haut", /\bt shirt|\btee\b|\btop\b|debardeur|\bpolo\b|chemis|blouse|tunique|maillot|caraco|bustier/],
  ["short", /short|bermuda/],
  ["bas", /\bjean|pantalon|jogg|legging|chino|survet|cargo/],
  ["chaussure", /chaussur|basket|sneaker|bott|sandale|escarpin|mocassin/],
  ["accessoire", /ceinture|echarpe|foulard|bonnet|casquette|chapeau|\bgant|\bsac\b|cravate/],
];
const familleDe = (type: string) => FAMILLES.find(([, r]) => r.test(nu(type)))?.[0] ?? null;

/** Familles que l'on confond d'une photo à l'autre : un gilet zippé passe pour une veste, une tunique pour une robe. */
const VOISINES = new Set(["haut maille", "maille veste", "haut robe", "jupe robe", "bas short"]);

function memeType(a: string, b: string): number {
  const [ma, mb] = [nu(a), nu(b)].map((s) => s.trim().split(/\s+/)[0]);
  const [fa, fb] = [familleDe(a), familleDe(b)];
  if (ma && ma === mb && fa === fb) return ma === "vetement" ? 0 : 2;
  if (!fa || !fb) return 0;
  if (fa === fb) return 1;
  return VOISINES.has([fa, fb].sort().join(" ")) ? 0 : -2;
}

// ---------------------------------------------------------------------------
// La couleur
// ---------------------------------------------------------------------------

/** Couleurs qu'un éclairage de chambre fait passer de l'une à l'autre. */
const NUANCES = [
  ["noir", "gris", "marine"],
  ["marine", "bleu", "bleu clair", "turquoise"],
  ["blanc", "creme", "beige", "gris", "argente"],
  ["beige", "marron", "abricot", "moutarde", "dore", "kaki"],
  ["rouge", "bordeaux", "corail", "orange", "marron"],
  ["rose", "fuchsia", "violet", "lila", "corail", "bordeaux"],
  ["vert", "vert fonce", "kaki", "menthe", "turquoise"],
  ["jaune", "moutarde", "dore", "orange", "abricot"],
];
// Les noms composés d'abord : « bleu clair » n'est pas « bleu ».
const COULEURS = [...new Set(NUANCES.flat())].sort((a, b) => b.length - a.length);

function couleursDe(texte: string | null): string[] {
  let reste = ` ${nu(texte).replace(/[^a-z ]/g, " ")} `;
  return COULEURS.filter((c) => {
    if (!reste.includes(` ${c} `)) return false;
    reste = reste.replaceAll(` ${c} `, " ");
    return true;
  });
}

function memeCouleur(a: string | null, b: string | null): number {
  const [ca, cb] = [couleursDe(a), couleursDe(b)];
  if (!ca.length || !cb.length) return a && b && nu(a) === nu(b) ? 1 : 0;
  if (ca.some((c) => cb.includes(c))) return 2;
  return NUANCES.some((n) => ca.some((c) => n.includes(c)) && cb.some((c) => n.includes(c))) ? 1 : -2;
}

// ---------------------------------------------------------------------------
// Ce qui ne change pas avec la lumière : la maille, le motif, les détails
// ---------------------------------------------------------------------------

const MAILLES: [string, RegExp][] = [
  ["torsades", /torsad|irlandais/],
  ["cotes", /cotel|maille anglaise/],
  ["velours", /velours/],
  ["polaire", /polaire|sherpa|mouton/],
  ["dentelle", /dentelle|crochet/],
  ["satin", /satin|soie/],
  ["cuir", /\bcuir\b|simili|\bdaim\b/],
];
const MOTIFS: [string, RegExp][] = [
  ["rayures", /\bray/],
  ["carreaux", /carreau|tartan|ecossais|vichy|madras/],
  ["losanges", /losange|argyle/],
  ["fleurs", /fleur|floral/],
  ["pois", /\bpois\b/],
  ["animal", /leopard|zebre|serpent|animal/],
  ["camouflage", /camouflage|militaire/],
  ["jacquard", /jacquard|damier/],
];
const DETAILS: RegExp[] = [
  /capuche/, /\bzip|fermeture/, /bouton/, /\blogo\b/, /brod/, /imprim/, /\bcol v\b/, /col rond|ras du cou/, /col montant|col roule|col cheminee/,
  /cordon/, /strass|clou/, /dechir|troue/, /poche/, /drapeau/, /reflechi/, /delav/, /crop|court/,
];

const lu = (i: GarmentInfo) => nu([i.type, i.distinctive, i.title, i.details].filter(Boolean).join(" . "));
/** « Col côtelé » ou « poignets côtelés » ne font pas une maille côtelée. */
const sansBords = (s: string) => s.replace(/\b(col|bords?|poignets?|bas|jambes?|taille|ceinture|ourlet|manches?)\b[a-z ]{0,14}cotel\w*/g, " ");
const trouves = (liste: [string, RegExp][], texte: string) => liste.filter(([, r]) => r.test(texte)).map(([n]) => n);

function memesIndices(a: GarmentInfo, b: GarmentInfo): number {
  const [ta, tb] = [lu(a), lu(b)];
  let points = 0;
  for (const [liste, xa, xb] of [
    [MAILLES, sansBords(ta), sansBords(tb)],
    [MOTIFS, ta, tb],
  ] as const) {
    const [ia, ib] = [trouves(liste, xa), trouves(liste, xb)];
    const communs = ia.filter((x) => ib.includes(x)).length;
    if (communs) points += 2;
    // Torsadé d'un côté, côtelé de l'autre : la lumière n'y est pour rien.
    else if (ia.length && ib.length) points -= 2;
  }
  return points + Math.min(1, DETAILS.filter((r) => r.test(ta) && r.test(tb)).length / 2);
}

// ---------------------------------------------------------------------------
// Ce qui interdit de réunir
// ---------------------------------------------------------------------------

/** « Tommy Jeans » et « Tommy Hilfiger », « Levi's » et « Denizen from Levi's » : la même étiquette lue deux fois. */
function marquesContraires(a: string | null, b: string | null): boolean {
  if (!a || !b) return false;
  const [sa, sb] = [serre(a), serre(b)];
  if (!sa || !sb || sa.includes(sb) || sb.includes(sa)) return false;
  const [ma, mb] = [nu(a).trim().split(/\s+/)[0], nu(b).trim().split(/\s+/)[0]];
  return !(ma.length >= 4 && ma === mb);
}

/** « S/P » et « S », « W31 » et « 31 » disent la même taille ; « 38 » et « M » ne se comparent pas. */
function taillesContraires(a: string | null, b: string | null): boolean {
  if (!a || !b) return false;
  const lire = (s: string) => {
    const mots = nu(s).split(/[^a-z0-9]+/);
    // Un jean se compare par son tour de taille : la longueur (L32) est la même pour tout le monde.
    const tour = mots.filter((m) => /^w\d{2}$/.test(m)).map((m) => m.slice(1));
    return { lettres: mots.filter((m) => /^(\d?x{0,3}[sml]|x{1,3}g|[pg])$/.test(m)), chiffres: tour.length ? tour : mots.filter((m) => /^\d{1,3}$/.test(m)) };
  };
  const [x, y] = [lire(a), lire(b)];
  const separes = (p: string[], q: string[]) => p.length > 0 && q.length > 0 && !p.some((m) => q.includes(m));
  if (x.lettres.length && y.lettres.length) return separes(x.lettres, y.lettres);
  return separes(x.chiffres, y.chiffres);
}

/** Une autre marque ou une autre taille lue sur l'étiquette : deux vêtements, quoi qu'on voie d'autre. */
export const seContredisent = (a: GarmentInfo, b: GarmentInfo): boolean => marquesContraires(a.brand, b.brand) || taillesContraires(a.size, b.size);

/**
 * Points de ressemblance, d'environ -6 (rien à voir) à +8 (même type, même
 * couleur, même motif, même marque). `grosPlan` : l'un des deux n'est vu que de tout près,
 * son type et sa couleur sont devinés, ils ne peuvent donc pas l'exclure.
 */
export function ressemblance(a: GarmentInfo, b: GarmentInfo, grosPlan = false): number {
  const type = memeType(a.type, b.type);
  const couleur = memeCouleur(a.color, b.color);
  const marque = a.brand && b.brand && !marquesContraires(a.brand, b.brand) ? 1 : 0;
  return (grosPlan ? Math.max(0, type) + Math.max(0, couleur) : type + couleur) + memesIndices(a, b) + marque;
}

/** Deux morceaux du même vêtement, une seule description : `b` complète ce qui manque à `a`. */
export function completer(a: GarmentInfo, b: GarmentInfo): GarmentInfo {
  const choisir = <K extends keyof GarmentInfo>(k: K) => (a[k] ?? b[k]) as GarmentInfo[K];
  return {
    // Sans type, ou juste « vêtement » : une étiquette seule, ou la marque du lot tapée à la main.
    type: a.type && a.type !== "vêtement" ? a.type : b.type || a.type,
    audience: choisir("audience"),
    color: choisir("color"),
    brand: choisir("brand"),
    size: choisir("size"),
    material: choisir("material"),
    distinctive: choisir("distinctive"),
    defects: [...new Set([...a.defects, ...b.defects])],
    title: choisir("title"),
    details: choisir("details"),
  };
}
