import { guessCategoryWithTitle } from "@/lib/catalog/vinted";
import { checkPhotos, photoCheckSentence } from "@/lib/domain/photo-check";
import { garmentTitle } from "@/lib/vision/garment-text";
import { A_VERIFIER } from "@/lib/vision/segments";
import type { PhotoVersions } from "./decode";
import type { RawExifDates, ResolvedDate } from "./exif-date";
import { CONFIDENCE_REVIEW_THRESHOLD, proposeGroups } from "./grouping";
import { newGroupKey, type EditableGroup, type GroupingState } from "./group-edit";

/** Une photo de la séance, prête dans le navigateur : rien n'est encore en ligne. */
export interface PhotoSeance {
  /** Empreinte SHA-256 du fichier d'origine : la même photo n'entre qu'une fois. */
  id: string;
  name: string;
  bytes: number;
  date: ResolvedDate;
  model?: string;
  /** Valeurs EXIF sources (dates, appareil ; jamais le GPS). */
  exif: RawExifDates;
  versions: PhotoVersions;
  /** Vignette affichée (adresse locale). */
  url: string;
}

const datee = (p: Pick<PhotoSeance, "date">) => !!p.date.takenAt && p.date.status !== "absente" && p.date.status !== "invalide";

/** Dans l'ordre de prise de vue ; les photos sans heure à la fin, dans l'ordre de leur nom (IMG_9 avant IMG_10). */
export function chronologie<P extends Pick<PhotoSeance, "date" | "name">>(photos: readonly P[]): P[] {
  return [...photos].sort((a, b) =>
    datee(a) && datee(b) ? a.date.takenAt!.localeCompare(b.date.takenAt!) : datee(a) ? -1 : datee(b) ? 1 : a.name.localeCompare(b.name, "fr", { numeric: true }),
  );
}

/** Les photos qui n'ont pas encore leur place : ni dans un vêtement, ni écartées. */
export function aRanger<P extends Pick<PhotoSeance, "id" | "date" | "name">>(photos: readonly P[], rangement: GroupingState): P[] {
  const placees = new Set([...rangement.groups.flatMap((g) => g.photoIds), ...rangement.trash]);
  return chronologie(photos.filter((p) => !placees.has(p.id)));
}

/** Sans l'IA : une pause coupe la série. Les photos sans heure restent ensemble, à trier à la main. */
export function rangerParHeure(photos: readonly Pick<PhotoSeance, "id" | "date" | "name">[], attendus?: number): EditableGroup[] {
  const r = proposeGroups(
    chronologie(photos).map((p) => ({ id: p.id, takenAt: p.date.takenAt, dateStatus: p.date.status })),
    { expectedGroups: attendus, gapSeconds: 45 },
  );
  const groupe = (photoIds: string[], confidence: number, notes: string[] = []): EditableGroup => ({ key: newGroupKey(), photoIds, confidence, source: "date", notes });
  return [...r.groups.map((g) => groupe(g.photoIds, g.confidence)), ...(r.undated.length ? [groupe(r.undated, 0.3, [SANS_HEURE])] : [])];
}
const SANS_HEURE = "photos sans heure de prise de vue";

/** Le nom qu'aura l'article, comme il s'affichera ensuite dans le tableau. */
export const titreDe = (g: Pick<EditableGroup, "info">): string | null => g.info?.title?.trim() || garmentTitle(g.info);

/** Ce qu'il faut demander à la personne, seulement quand Vendia hésite. */
export function question(g: EditableGroup): string | null {
  if (g.touche || g.confidence >= CONFIDENCE_REVIEW_THRESHOLD) return null;
  if (g.photoIds.length === 1) return "Une seule photo. Elle va peut-être avec un autre vêtement ?";
  if (g.notes.includes(SANS_HEURE)) return "Ces photos n’ont pas d’heure de prise de vue. C’est un seul vêtement ?";
  if (g.notes.includes(A_VERIFIER)) return "Vendia a réuni des photos qui se ressemblent. C’est bien le même vêtement ?";
  return g.source === "date" ? "Rangées par heure seulement. C’est bien le même vêtement ?" : "Vendia hésite. C’est bien le même vêtement sur toutes les photos ?";
}

/** La photo qui manque pour vendre (le vêtement en entier, le défaut de près), tant qu'on l'a sous la main. */
export function photoAPrendre(g: EditableGroup): string | null {
  if (g.targetItemId) return null;
  const check = checkPhotos({
    views: g.photoIds.map((id) => g.views?.[id] ?? null),
    defects: g.info?.defects.length ?? 0,
    sizeLabel: g.info?.size ?? null,
    categoryKey: categorieDe(g),
    complete: false,
  });
  return check.needsWork ? photoCheckSentence(check) : null;
}

export const categorieDe = (g: Pick<EditableGroup, "info">): string | null => guessCategoryWithTitle(g.info?.type, g.info?.title, g.info?.audience);

/** La marque du lot complète les vêtements dont aucune étiquette n'a été lue. */
export function avecMarque(state: GroupingState, marque: string): GroupingState {
  const brand = marque.trim();
  if (!brand) return state;
  const vide = { type: "", audience: null, color: null, size: null, material: null, distinctive: null, defects: [] };
  return { ...state, groups: state.groups.map((g) => (g.info?.brand ? g : { ...g, info: { ...vide, ...g.info, brand } })) };
}
