/**
 * Calendrier des saisons pour l'achat-revente de vêtements.
 *
 * Ce sont des ESTIMATIONS : tendances observées par les revendeurs
 * (guides du vendeur, calendriers publiés par des sites de revendeurs
 * en 2026), pas des statistiques Vinted. Règle de base : acheter 1 à
 * 2 mois avant la saison de vente, publier quand la demande monte.
 */

export interface SeasonGroup {
  key: string;
  label: string;
  /** Exemples affichés dans la page. */
  examples: string;
  /** Reconnaît un article par sa catégorie ou son titre. */
  match: RegExp;
  /** Mois (1 à 12) où la demande est forte. */
  sell: number[];
  /** Mois où acheter pour être prêt à temps. */
  buy: number[];
  /** Se vend toute l'année ; `sell` indique alors les pics. */
  allYear?: boolean;
}

// L'ordre compte : le premier groupe qui reconnaît l'article l'emporte.
export const SEASON_GROUPS: SeasonGroup[] = [
  {
    key: "maillots",
    label: "Maillots de bain",
    examples: "maillots, shorts de bain",
    match: /maillot|bain|bikini/i,
    sell: [4, 5, 6, 7],
    buy: [11, 12, 1, 2],
  },
  {
    key: "manteaux",
    label: "Manteaux et doudounes",
    examples: "doudounes, parkas, manteaux en laine, blousons chauds",
    match: /doudoune|parka|manteau|blouson|anorak/i,
    sell: [9, 10, 11, 12, 1],
    buy: [6, 7, 8, 9],
  },
  {
    key: "mi_saison",
    label: "Vestes mi-saison",
    examples: "trenchs, vestes en jean, coupe-vent, blazers",
    match: /trench|veste|coupe-vent|blazer|gilet sans manches/i,
    sell: [3, 4, 5, 9, 10],
    buy: [1, 2, 7, 8],
  },
  {
    key: "maille",
    label: "Pulls, maille et polaires",
    examples: "pulls en laine, cardigans, cols roulés, polaires, sweats",
    match: /pull|cardigan|col roulé|maille|polaire|sweat|gilet|knit/i,
    sell: [9, 10, 11, 12, 1, 2],
    buy: [7, 8, 9, 10],
  },
  {
    key: "robes",
    label: "Robes et jupes",
    examples: "robes d’été, robes midi, jupes légères",
    match: /robe|jupe|combinaison|combishort/i,
    sell: [4, 5, 6, 7, 8],
    buy: [2, 3],
  },
  {
    key: "ete",
    label: "Pièces d’été",
    examples: "shorts, bermudas, t-shirts, chemises légères, débardeurs",
    match: /short|bermuda|t-shirt|tee-shirt|débardeur|chemise|polo|top|blouse/i,
    sell: [5, 6, 7, 8],
    buy: [2, 3, 4],
  },
  {
    key: "denim",
    label: "Jeans et basiques",
    examples: "jeans Levi’s, chinos, basiques de rentrée",
    match: /jean|chino|pantalon/i,
    sell: [8, 9, 10],
    buy: [6, 7],
    allYear: true,
  },
  {
    key: "chaussures_hiver",
    label: "Bottes et chaussures chaudes",
    examples: "bottes, boots, chaussures montantes",
    match: /botte|boots|bottine/i,
    sell: [9, 10, 11, 12],
    buy: [7, 8],
  },
  {
    key: "fetes",
    label: "Fêtes et cadeaux",
    examples: "pièces de soirée, pulls de Noël, accessoires à offrir",
    match: /soirée|paillette|noël|noel/i,
    sell: [11, 12],
    buy: [9, 10],
  },
];

/** Repères propres à chaque mois. */
export const MONTH_NOTES: Record<number, string> = {
  1: "Soldes d’hiver : pulls et manteaux partent à petit prix. Bon moment pour écouler la fin de saison.",
  2: "La maille se vend encore. Préparez déjà robes et pièces d’été.",
  3: "Premières vestes légères et trenchs. Les bermudas et shorts peuvent se publier dès la fin du mois.",
  4: "Robes, couleurs et maillots arrivent. Mariages et beaux jours relancent la demande.",
  5: "Pleine saison des robes et pièces légères.",
  6: "Été en vente. C’est le moment d’acheter manteaux, doudounes et maille pour l’automne.",
  7: "Vacances : maillots et pièces d’été. Continuez à acheter pour l’hiver.",
  8: "Rentrée : jeans, basiques et sportswear sont au plus haut.",
  9: "Retour de la maille, des vestes et des premiers manteaux. Gardez quelques pièces d’été en ligne.",
  10: "Manteaux, pulls épais et bottes. Préparez les pièces de fête.",
  11: "Doudounes et gros pulls. Black Friday en fin de mois. Commandez les maillots pour avril.",
  12: "Cadeaux et pièces de fête, surtout les premières semaines. Accessoires chauds.",
};

export const MONTH_NAMES = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
] as const;

export function monthName(month: number): string {
  return MONTH_NAMES[(((month - 1) % 12) + 12) % 12];
}

/** Mois courant (1 à 12) à Paris. */
export function currentMonth(now = new Date()): number {
  return Number(new Intl.DateTimeFormat("fr-FR", { month: "numeric", timeZone: "Europe/Paris" }).format(now));
}

export interface MonthPlan {
  month: number;
  publish: SeasonGroup[];
  buy: SeasonGroup[];
  note: string;
}

export function monthPlan(month: number): MonthPlan {
  return {
    month,
    publish: SEASON_GROUPS.filter((g) => g.sell.includes(month)),
    buy: SEASON_GROUPS.filter((g) => g.buy.includes(month)),
    note: MONTH_NOTES[month],
  };
}

/** « d’avril à juillet », « de septembre à octobre et de mars à mai » */
const depuis = (months: number[]) =>
  formatMonths(months)
    .split(" et ")
    .map((p) => (/^[aeiouyéèê]/i.test(p) ? `d’${p}` : `de ${p}`))
    .join(" et ");

/**
 * Une idée d'achat pour aujourd'hui : ce qui coûte peu maintenant et se vendra bien à sa saison.
 * Quand le mois en propose plusieurs, elles tournent d'un jour à l'autre.
 */
export function astuceDuJour(jour: string): { titre: string; texte: string } {
  const [, mois, date] = jour.split("-").map(Number);
  const { buy, publish } = monthPlan(mois);
  const nom = (g: SeasonGroup) => (g.key === "fetes" ? "tenues de fête et des cadeaux" : g.label.charAt(0).toLowerCase() + g.label.slice(1));
  if (!buy.length) {
    const g = publish[date % publish.length];
    return { titre: `En ${monthName(mois)}, publiez vos ${nom(g).replace(" et des ", " et vos ")}`, texte: `C’est le moment où ça se vend le mieux : ${g.examples}.` };
  }
  const g = buy[date % buy.length];
  return {
    titre: `En ${monthName(mois)}, cherchez des ${nom(g)}`,
    texte: g.sell.includes(mois) ? `Ça se vend déjà bien, et jusqu’à la fin de la saison : ${g.examples}.` : `C’est hors saison, donc moins cher. Ça se vend ensuite ${depuis(g.sell)} : ${g.examples}.`,
  };
}

/** Groupe de saison d'un article, d'après sa catégorie puis son titre. */
export function seasonGroupFor(text: { category?: string | null; title?: string | null }): SeasonGroup | null {
  // Du plus précis au plus général : « … > Manteaux et vestes > Vestes en jean » est une veste mi-saison.
  const segments = (text.category ?? "").split(">").map((s) => s.trim()).filter(Boolean).reverse();
  for (const source of [...segments, text.title]) {
    if (!source) continue;
    const g = SEASON_GROUPS.find((s) => s.match.test(source));
    if (g) return g;
  }
  return null;
}

/** Plages de mois lisibles : [9,10,11,12,1] → « septembre à janvier ». */
export function formatMonths(months: number[]): string {
  if (months.length === 0) return "";
  if (months.length === 12) return "toute l’année";
  const set = new Set(months);
  // Début d'une plage : mois présent dont le précédent est absent.
  const starts = months.filter((m) => !set.has(m === 1 ? 12 : m - 1)).sort((a, b) => a - b);
  const ranges = starts.map((start) => {
    let end = start;
    while (set.has(end === 12 ? 1 : end + 1) && (end === 12 ? 1 : end + 1) !== start) end = end === 12 ? 1 : end + 1;
    return end === start ? monthName(start) : `${monthName(start)} à ${monthName(end)}`;
  });
  return ranges.join(" et ");
}

export interface SeasonHint {
  group: SeasonGroup;
  inSeason: boolean;
  text: string;
}

/** Conseil de saison pour un article, pour le mois donné. */
export function seasonHint(text: { category?: string | null; title?: string | null }, month: number): SeasonHint | null {
  const group = seasonGroupFor(text);
  if (!group) return null;
  const inSeason = group.sell.includes(month);
  const now = monthName(month);
  const peak = formatMonths(group.sell);
  let line: string;
  if (group.allYear) {
    line = inSeason
      ? `${group.label} : se vendent toute l’année, avec un pic en ce moment (${now}).`
      : `${group.label} : se vendent toute l’année, avec un pic de ${peak}.`;
  } else {
    line = inSeason
      ? `${group.label} : bonne période pour publier (${now}).`
      : `${group.label} : hors saison en ${now}. La demande monte de ${peak}. Publiez quand même si le stock doit tourner, avec un prix adapté.`;
  }
  return { group, inSeason: inSeason || !!group.allYear, text: line };
}

/** Premier mois de forte demande après le mois donné (pour « acheter pour … »). */
export function nextSellMonth(group: SeasonGroup, month: number): number | null {
  for (let i = 1; i <= 12; i++) {
    const m = ((month - 1 + i) % 12) + 1;
    if (group.sell.includes(m)) return m;
  }
  return null;
}
