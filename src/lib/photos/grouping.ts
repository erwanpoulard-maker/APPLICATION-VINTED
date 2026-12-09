/**
 * Regroupement des photos par vêtement.
 *
 * Mesuré sur les vraies photos de l'utilisateur : un simple seuil ne suffit
 * pas (38 s entre deux articles, jusqu'à 30 s dans un même article).
 *
 * Règle :
 * - Les photos sont triées par date de prise de vue (EXIF).
 * - Si l'on connaît le nombre N d'articles saisis pour la séance, on coupe aux
 *   N−1 plus grands écarts (pas de seuil fixe).
 * - Sinon, on coupe là où l'écart dépasse le seuil réglable (45 s par défaut).
 * - Chaque groupe reçoit un indice de confiance (0 à 1) et ses raisons.
 * - Les photos sans date fiable ne sont jamais classées d'office.
 *
 * Rien n'est définitif : l'utilisateur confirme ou corrige chaque groupe.
 */

export interface DatedPhoto {
  id: string;
  /** ISO 8601 UTC, ou null si la date est absente. */
  takenAt: string | null;
  dateStatus?: "ok" | "absente" | "invalide" | "ambigue" | "corrigee";
}

export type GroupReason =
  | { kind: "coupure_nette"; ratio: number }
  | { kind: "coupure_faible"; ratio: number }
  | { kind: "ecart_interne_long"; seconds: number }
  | { kind: "photo_seule" }
  | { kind: "beaucoup_de_photos"; count: number }
  | { kind: "date_ambigue"; count: number };

export interface ProposedGroup {
  position: number;
  photoIds: string[];
  startAt: string;
  endAt: string;
  /** Écart (s) avec le groupe précédent, null pour le premier. */
  gapBefore: number | null;
  /** Écart (s) avec le groupe suivant, null pour le dernier. */
  gapAfter: number | null;
  /** Plus long écart (s) à l'intérieur du groupe. */
  maxInternalGap: number;
  confidence: number;
  reasons: GroupReason[];
}

export interface GroupingOptions {
  /** Nombre d'articles saisis pour la séance, si connu. */
  expectedGroups?: number;
  /** Seuil utilisé quand le nombre d'articles est inconnu. */
  gapSeconds?: number;
}

export interface GroupingResult {
  groups: ProposedGroup[];
  /** Photos sans date exploitable : à dater à la main. */
  undated: string[];
  mode: "nombre_articles" | "seuil";
}

/** Seuil de confiance en dessous duquel le groupe est affiché « à vérifier ». */
export const CONFIDENCE_REVIEW_THRESHOLD = 0.7;

const round2 = (n: number) => Math.round(n * 100) / 100;

export function proposeGroups(photos: DatedPhoto[], options: GroupingOptions = {}): GroupingResult {
  const gapThreshold = options.gapSeconds ?? 45;
  const undated = photos.filter((p) => !p.takenAt || p.dateStatus === "absente" || p.dateStatus === "invalide").map((p) => p.id);
  const dated = photos
    .filter((p) => !undated.includes(p.id))
    .map((p) => ({ ...p, t: Date.parse(p.takenAt as string) }))
    // Tri stable : à date égale, l'ordre d'arrivée est conservé.
    .sort((a, b) => a.t - b.t);

  const mode = options.expectedGroups && options.expectedGroups > 0 ? "nombre_articles" : "seuil";
  if (dated.length === 0) return { groups: [], undated, mode };

  // gaps[i] = écart entre la photo i et la photo i+1, en secondes.
  const gaps = dated.slice(1).map((p, i) => (p.t - dated[i].t) / 1000);

  let cutAfter: number[];
  if (mode === "nombre_articles") {
    const cuts = Math.min((options.expectedGroups as number) - 1, gaps.length);
    cutAfter = gaps
      .map((g, i) => ({ g, i }))
      .sort((a, b) => b.g - a.g || a.i - b.i)
      .slice(0, cuts)
      .map((x) => x.i)
      .sort((a, b) => a - b);
  } else {
    cutAfter = gaps.flatMap((g, i) => (g > gapThreshold ? [i] : []));
  }

  // Découpage.
  const ranges: [number, number][] = [];
  let start = 0;
  for (const c of cutAfter) {
    ranges.push([start, c]);
    start = c + 1;
  }
  ranges.push([start, dated.length - 1]);

  const groups = ranges.map(([from, to], idx): ProposedGroup => {
    const internal = gaps.slice(from, to);
    const maxInternalGap = internal.length ? Math.max(...internal) : 0;
    const gapBefore = from > 0 ? gaps[from - 1] : null;
    const gapAfter = to < dated.length - 1 ? gaps[to] : null;
    const members = dated.slice(from, to + 1);
    return {
      position: idx + 1,
      photoIds: members.map((p) => p.id),
      startAt: new Date(members[0].t).toISOString(),
      endAt: new Date(members[members.length - 1].t).toISOString(),
      gapBefore,
      gapAfter,
      maxInternalGap,
      ...scoreGroup({
        count: members.length,
        maxInternalGap,
        boundaryGaps: [gapBefore, gapAfter].filter((g): g is number => g != null),
        ambiguous: members.filter((p) => p.dateStatus === "ambigue").length,
        gapThreshold,
      }),
    };
  });

  return { groups, undated, mode };
}

function scoreGroup(input: {
  count: number;
  maxInternalGap: number;
  boundaryGaps: number[];
  ambiguous: number;
  gapThreshold: number;
}): { confidence: number; reasons: GroupReason[] } {
  const reasons: GroupReason[] = [];
  let confidence: number;

  if (input.boundaryGaps.length === 0) {
    // Un seul groupe : on ne peut juger que sa cohérence interne.
    confidence = input.maxInternalGap <= input.gapThreshold ? 0.9 : 0.5;
  } else {
    // Netteté de la coupure : la plus petite coupure autour du groupe
    // comparée au plus long écart interne (1 s minimum pour éviter /0).
    const weakestBoundary = Math.min(...input.boundaryGaps);
    const ratio = weakestBoundary / Math.max(input.maxInternalGap, 1);
    // ratio 1 → 0,35 ; ratio 2 → 0,75 ; ratio ≥ 2,5 → 0,95
    confidence = Math.min(0.95, Math.max(0.1, 0.35 + (ratio - 1) * 0.4));
    reasons.push(ratio >= 2 ? { kind: "coupure_nette", ratio: round2(ratio) } : { kind: "coupure_faible", ratio: round2(ratio) });
  }

  if (input.maxInternalGap > input.gapThreshold) {
    reasons.push({ kind: "ecart_interne_long", seconds: Math.round(input.maxInternalGap) });
  }
  if (input.count === 1) {
    // Une photo seule est presque toujours une erreur de découpage : toujours à vérifier.
    confidence = Math.min(confidence, 0.95) - 0.3;
    reasons.push({ kind: "photo_seule" });
  } else if (input.count > 10) {
    confidence -= 0.15;
    reasons.push({ kind: "beaucoup_de_photos", count: input.count });
  }
  if (input.ambiguous > 0) {
    confidence -= 0.1;
    reasons.push({ kind: "date_ambigue", count: input.ambiguous });
  }

  return { confidence: round2(Math.min(1, Math.max(0, confidence))), reasons };
}

/** « 38 s », « 5 min 55 s ». */
export function formatGap(seconds: number): string {
  const s = Math.round(seconds);
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  const rest = s % 60;
  return rest ? `${m} min ${rest} s` : `${m} min`;
}

/** Phrase courte pour l'écran de validation. */
export function describeReason(r: GroupReason): string {
  switch (r.kind) {
    case "coupure_nette":
      return "séparation nette avec les séries voisines";
    case "coupure_faible":
      return "séparation peu marquée avec une série voisine";
    case "ecart_interne_long":
      return `pause de ${formatGap(r.seconds)} au milieu de la série`;
    case "photo_seule":
      return "une seule photo";
    case "beaucoup_de_photos":
      return `${r.count} photos, peut-être deux vêtements`;
    case "date_ambigue":
      return `${r.count} photo(s) à la date incertaine`;
  }
}
