import type { GarmentInfo, PhotoView } from "@/lib/vision/types";

/**
 * Corrections manuelles des groupes proposés (écran d'import).
 * Fonctions pures : chaque action renvoie un nouvel état, rien n'est modifié
 * en place, ce qui rend l'annulation triviale et les tests simples.
 */

export interface EditableGroup {
  key: string;
  photoIds: string[];
  /** 0 à 1. Passe à 1 dès que l'utilisateur a touché le groupe. */
  confidence: number;
  source: "vision" | "date" | "manuel";
  info?: GarmentInfo;
  views?: Record<string, PhotoView>;
  notes: string[];
  /**
   * Article déjà enregistré qui recevra ces photos (photo oubliée, vêtement
   * rephotographié). undefined = choix par défaut, null = nouvel article.
   */
  targetItemId?: string | null;
  /** Le numéro que la personne a écrit sur ce vêtement (« 1.15 »), tapé pendant l'import. */
  numero?: string | null;
}

export interface GroupingState {
  groups: EditableGroup[];
  /** Photos écartées (corbeille), restaurables. */
  trash: string[];
}

let counter = 0;
export const newGroupKey = () => `g${Date.now().toString(36)}${(counter++).toString(36)}`;

function touched(g: EditableGroup): EditableGroup {
  return { ...g, confidence: 1, notes: [] };
}

function withoutPhoto(state: GroupingState, photoId: string): GroupingState {
  return {
    trash: state.trash.filter((id) => id !== photoId),
    groups: state.groups
      .map((g) => (g.photoIds.includes(photoId) ? touched({ ...g, photoIds: g.photoIds.filter((id) => id !== photoId) }) : g))
      .filter((g) => g.photoIds.length > 0),
  };
}

/** Déplace une photo vers un groupe (à la fin, ou avant une autre photo). */
export function movePhoto(state: GroupingState, photoId: string, toKey: string, beforePhotoId?: string): GroupingState {
  if (!state.groups.some((g) => g.key === toKey)) return state;
  const cleaned = withoutPhoto(state, photoId);
  return {
    ...cleaned,
    groups: cleaned.groups.map((g) => {
      if (g.key !== toKey) return g;
      const ids = [...g.photoIds];
      const at = beforePhotoId ? ids.indexOf(beforePhotoId) : -1;
      ids.splice(at >= 0 ? at : ids.length, 0, photoId);
      return touched({ ...g, photoIds: ids });
    }),
  };
}

/** Déplace une photo vers le groupe précédent (-1) ou suivant (+1). */
export function shiftPhoto(state: GroupingState, photoId: string, direction: -1 | 1): GroupingState {
  const from = state.groups.findIndex((g) => g.photoIds.includes(photoId));
  const target = state.groups[from + direction];
  if (from < 0 || !target) return state;
  // Vers le groupe précédent : en dernière position ; vers le suivant : en première.
  return movePhoto(state, photoId, target.key, direction === 1 ? target.photoIds[0] : undefined);
}

/** « Nouveau vêtement à partir d'ici » : la photo et les suivantes forment un nouveau groupe. */
export function splitAt(state: GroupingState, photoId: string): GroupingState {
  const idx = state.groups.findIndex((g) => g.photoIds.includes(photoId));
  if (idx < 0) return state;
  const g = state.groups[idx];
  const at = g.photoIds.indexOf(photoId);
  if (at === 0) return state;
  const first = touched({ ...g, photoIds: g.photoIds.slice(0, at) });
  const second: EditableGroup = { key: newGroupKey(), photoIds: g.photoIds.slice(at), confidence: 1, source: "manuel", notes: [] };
  const groups = [...state.groups];
  groups.splice(idx, 1, first, second);
  return { ...state, groups };
}

/** Réunit un groupe avec le précédent (même vêtement coupé en deux). */
export function mergeWithPrevious(state: GroupingState, key: string): GroupingState {
  const idx = state.groups.findIndex((g) => g.key === key);
  if (idx <= 0) return state;
  const prev = state.groups[idx - 1];
  const cur = state.groups[idx];
  const merged = touched({
    ...prev,
    photoIds: [...prev.photoIds, ...cur.photoIds],
    info: prev.info ?? cur.info,
    numero: prev.numero ?? cur.numero,
    views: { ...cur.views, ...prev.views },
  });
  const groups = [...state.groups];
  groups.splice(idx - 1, 2, merged);
  return { ...state, groups };
}

/** Écarte une photo (floue, hors sujet). Rien n'est supprimé. */
export function trashPhoto(state: GroupingState, photoId: string): GroupingState {
  const cleaned = withoutPhoto(state, photoId);
  return { ...cleaned, trash: [...cleaned.trash, photoId] };
}

/**
 * Remet une photo de la corbeille dans le groupe le plus proche dans le temps
 * (celui de la photo qui la précède chronologiquement).
 */
export function restorePhoto(state: GroupingState, photoId: string, chronological: string[]): GroupingState {
  if (!state.trash.includes(photoId)) return state;
  const pos = chronological.indexOf(photoId);
  const placed = new Map<string, string>();
  for (const g of state.groups) for (const id of g.photoIds) placed.set(id, g.key);
  let targetKey: string | undefined;
  for (let i = pos - 1; i >= 0 && !targetKey; i--) targetKey = placed.get(chronological[i]);
  for (let i = pos + 1; i < chronological.length && !targetKey; i++) targetKey = placed.get(chronological[i]);
  const trash = state.trash.filter((id) => id !== photoId);
  if (!targetKey) {
    return { trash, groups: [...state.groups, { key: newGroupKey(), photoIds: [photoId], confidence: 1, source: "manuel", notes: [] }] };
  }
  return movePhoto({ ...state, trash }, photoId, targetKey);
}

/** Met la photo en première position : c'est la photo principale de l'annonce. */
export function setMain(state: GroupingState, photoId: string): GroupingState {
  return {
    ...state,
    groups: state.groups.map((g) =>
      g.photoIds.includes(photoId) ? { ...g, photoIds: [photoId, ...g.photoIds.filter((id) => id !== photoId)] } : g,
    ),
  };
}

/** Note le numéro écrit sur un vêtement (null = pas de numéro). Les photos ne bougent pas. */
export function numeroter(state: GroupingState, key: string, numero: string | null): GroupingState {
  return { ...state, groups: state.groups.map((g) => (g.key === key ? { ...g, numero } : g)) };
}

/** Résumé lisible d'un vêtement reconnu : « T-shirt noir · Bisbee · taille M ». */
export function describeGarment(info: GarmentInfo | undefined): string | null {
  if (!info) return null;
  const head = [capitalize(info.type), info.color].filter(Boolean).join(" ");
  return [head, info.brand, info.size ? `taille ${info.size}` : null].filter(Boolean).join(" · ");
}

function capitalize(s: string) {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

/** Fusionne un groupe dans un autre (pas forcément voisin) : photos ajoutées à la fin. */
export function mergeInto(state: GroupingState, fromKey: string, intoKey: string): GroupingState {
  const from = state.groups.find((g) => g.key === fromKey);
  const into = state.groups.find((g) => g.key === intoKey);
  if (!from || !into || from === into) return state;
  const merged = touched({ ...into, photoIds: [...into.photoIds, ...from.photoIds], info: into.info ?? from.info, numero: into.numero ?? from.numero, views: { ...from.views, ...into.views } });
  return { ...state, groups: state.groups.filter((g) => g.key !== fromKey).map((g) => (g.key === intoKey ? merged : g)) };
}

const first = (s: string | null | undefined) => s?.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").split(/[\s-]+/)[0] ?? null;
const same = (a: string | null | undefined, b: string | null | undefined) =>
  !!a && !!b && a.toLowerCase().replace(/\s+/g, "") === b.toLowerCase().replace(/\s+/g, "");
const conflict = (a: string | null | undefined, b: string | null | undefined) => !!a && !!b && !same(a, b);

/**
 * Photos prises dans le désordre : un même vêtement peut apparaître en deux
 * groupes éloignés. Pour chaque groupe, l'éventuel groupe précédent (non voisin)
 * qui lui ressemble : même type et même couleur, sans marque ni taille contraires.
 * Ce n'est qu'une suggestion, la fusion se fait d'un clic.
 */
export function lookalikes(groups: EditableGroup[]): Map<string, string> {
  const out = new Map<string, string>();
  groups.forEach((g, i) => {
    const a = g.info;
    if (!a?.type) return;
    for (let j = i - 2; j >= 0; j--) {
      const b = groups[j].info;
      if (!b?.type) continue;
      if (first(a.type) !== first(b.type) || !a.color || first(a.color) !== first(b.color)) continue;
      if (conflict(a.brand, b.brand) || conflict(a.size, b.size)) continue;
      out.set(g.key, groups[j].key);
      return;
    }
  });
  return out;
}

/** Déplace plusieurs photos (dans l'ordre chronologique) vers un groupe. */
export function moveMany(state: GroupingState, photoIds: string[], toKey: string): GroupingState {
  if (!state.groups.some((g) => g.key === toKey)) return state;
  return photoIds.reduce((s, id) => movePhoto(s, id, toKey), state);
}

/** Met plusieurs photos à la corbeille (restaurables). */
export function trashMany(state: GroupingState, photoIds: string[]): GroupingState {
  return photoIds.reduce((s, id) => trashPhoto(s, id), state);
}

/** Fait un nouveau vêtement des photos choisies, placé à la position de la première. */
export function newGroupFrom(state: GroupingState, photoIds: string[]): GroupingState {
  if (photoIds.length === 0) return state;
  const at = state.groups.findIndex((g) => g.photoIds.includes(photoIds[0]));
  let next = state;
  for (const id of photoIds) next = withoutPhoto(next, id);
  const group: EditableGroup = { key: newGroupKey(), photoIds: [...photoIds], confidence: 1, source: "manuel", notes: [] };
  const groups = [...next.groups];
  // Après le groupe d'origine s'il existe encore, sinon à sa place, sinon à la fin.
  const origin = at >= 0 ? state.groups[at].key : null;
  const pos = origin ? groups.findIndex((g) => g.key === origin) : -1;
  groups.splice(pos >= 0 ? pos + 1 : at >= 0 ? Math.min(at, groups.length) : groups.length, 0, group);
  return { ...next, groups };
}

/** « 11 », « vêtement 11 », « v11 » → index 10 ; null si illisible ou hors liste. */
export function parseGroupNumber(text: string, count: number): number | null {
  const m = text.trim().match(/(\d{1,4})\s*$/);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 1 && n <= count ? n - 1 : null;
}
