import { completer } from "@/lib/vision/ressemblance";
import { A_VERIFIER } from "@/lib/vision/segments";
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
  /** Rangé ou validé à la main : plus rien ne le change tout seul. */
  touche?: boolean;
  /** Ses photos ont changé à la main : sa description ne lui va peut-être plus, Vendia le relit. */
  relire?: boolean;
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

const touched = (g: EditableGroup): EditableGroup => ({ ...g, confidence: 1, notes: [], touche: true });

/** Un vêtement fait à la main : ces photos-là, avec ce que l'IA avait vu sur chacune. */
function nouveau(state: GroupingState, photoIds: string[]): EditableGroup {
  const views: Record<string, PhotoView> = {};
  for (const g of state.groups) for (const id of photoIds) if (g.photoIds.includes(id) && g.views?.[id]) views[id] = g.views[id];
  return { key: newGroupKey(), photoIds: [...photoIds], confidence: 1, touche: true, relire: true, source: "manuel", views, notes: [] };
}

/** Le groupe le plus fourni décrit le mieux le vêtement ; les autres complètent ce qui lui manque. */
function decritEnsemble(groups: EditableGroup[]): GarmentInfo | undefined {
  const infos = [...groups].sort((a, b) => b.photoIds.length - a.photoIds.length).flatMap((g) => g.info ?? []);
  return infos.length ? infos.reduce(completer) : undefined;
}

function withoutPhoto(state: GroupingState, photoId: string, relire = false): GroupingState {
  return {
    trash: state.trash.filter((id) => id !== photoId),
    groups: state.groups
      .map((g) => (g.photoIds.includes(photoId) ? touched({ ...g, photoIds: g.photoIds.filter((id) => id !== photoId), relire: g.relire || relire }) : g))
      .filter((g) => g.photoIds.length > 0),
  };
}

/** Déplace une photo vers un groupe (à la fin, ou avant une autre photo). */
export function movePhoto(state: GroupingState, photoId: string, toKey: string, beforePhotoId?: string): GroupingState {
  if (!state.groups.some((g) => g.key === toKey)) return state;
  const de = state.groups.find((g) => g.photoIds.includes(photoId));
  // Même groupe : seul l'ordre des photos change.
  const ailleurs = de !== undefined && de.key !== toKey;
  // Sa dernière photo s'en va : ce qu'on savait de lui (marque, taille lues sur l'étiquette) la suit.
  const vide = ailleurs && de.photoIds.length === 1;
  const place = (g: EditableGroup) => {
    const ids = g.photoIds.filter((id) => id !== photoId);
    const at = beforePhotoId ? ids.indexOf(beforePhotoId) : -1;
    ids.splice(at >= 0 ? at : ids.length, 0, photoId);
    return ids;
  };
  if (!ailleurs && de) return { ...state, groups: state.groups.map((g) => (g.key === toKey ? { ...g, photoIds: place(g) } : g)) };
  const cleaned = withoutPhoto(state, photoId, true);
  const vue = de?.views?.[photoId];
  return {
    ...cleaned,
    groups: cleaned.groups.map((g) =>
      g.key === toKey
        ? touched({
            ...g,
            photoIds: place(g),
            info: vide ? decritEnsemble([g, de]) : g.info,
            numero: g.numero ?? (vide ? de.numero : undefined),
            relire: g.relire || (ailleurs && !(vide && de.info)),
            views: vue ? { ...g.views, [photoId]: vue } : g.views,
          })
        : g,
    ),
  };
}

/** « Nouveau vêtement à partir d'ici » : la photo et les suivantes forment un nouveau groupe. */
export function splitAt(state: GroupingState, photoId: string): GroupingState {
  const g = state.groups.find((x) => x.photoIds.includes(photoId));
  const at = g?.photoIds.indexOf(photoId) ?? 0;
  if (!g || at === 0) return state;
  const reste = touched({ ...g, photoIds: g.photoIds.slice(0, at), relire: true });
  return { ...state, groups: state.groups.flatMap((x) => (x === g ? [reste, nouveau(state, g.photoIds.slice(at))] : [x])) };
}

/** Réunit des groupes dans le premier de la liste : le même vêtement coupé en morceaux. */
function reunir(state: GroupingState, keys: string[]): GroupingState {
  const morceaux = [...new Set(keys)].flatMap((k) => state.groups.find((g) => g.key === k) ?? []);
  if (morceaux.length < 2) return state;
  const [dans, ...autres] = morceaux;
  const entier = touched({
    ...dans,
    photoIds: morceaux.flatMap((g) => g.photoIds),
    info: decritEnsemble(morceaux),
    numero: morceaux.find((g) => g.numero)?.numero ?? dans.numero,
    targetItemId: morceaux.find((g) => g.targetItemId)?.targetItemId ?? dans.targetItemId,
    relire: morceaux.some((g) => g.relire || !g.info),
    views: Object.assign({}, ...morceaux.map((g) => g.views)),
  });
  return { ...state, groups: state.groups.filter((g) => !autres.includes(g)).map((g) => (g === dans ? entier : g)) };
}

/** Réunit un groupe avec le précédent (même vêtement coupé en deux). */
export function mergeWithPrevious(state: GroupingState, key: string): GroupingState {
  const idx = state.groups.findIndex((g) => g.key === key);
  return idx <= 0 ? state : reunir(state, [state.groups[idx - 1].key, key]);
}

/** Fusionne un groupe dans un autre (pas forcément voisin) : photos ajoutées à la fin. */
export const mergeInto = (state: GroupingState, fromKey: string, intoKey: string): GroupingState => reunir(state, [intoKey, fromKey]);

/** « C'est un seul vêtement » : toutes les photos ensemble. */
export const toutReunir = (state: GroupingState): GroupingState => reunir(state, state.groups.map((g) => g.key));

/** « Oui, c'est bien ça » : la personne a regardé, on ne redemande plus. */
export const valider = (state: GroupingState, key: string): GroupingState => ({ ...state, groups: state.groups.map((g) => (g.key === key ? touched(g) : g)) });

/** L'article déjà enregistré qui recevra ces photos (null = un nouvel article). Deux groupes pour le même article n'en font qu'un. */
export function viser(state: GroupingState, key: string, itemId: string | null): GroupingState {
  const deja = itemId ? state.groups.find((g) => g.targetItemId === itemId && g.key !== key) : undefined;
  if (deja) return mergeInto(state, key, deja.key);
  return { ...state, groups: state.groups.map((g) => (g.key === key ? { ...g, targetItemId: itemId } : g)) };
}

/** Ce que l'IA vient de relire, si les photos n'ont pas encore changé entre-temps. `lu` absent : elle n'a pas répondu. */
export function decrire(state: GroupingState, key: string, photoIds: string[], lu?: Pick<EditableGroup, "info" | "views">): GroupingState {
  const memes = (g: EditableGroup) => g.photoIds.length === photoIds.length && g.photoIds.every((id) => photoIds.includes(id));
  return {
    ...state,
    groups: state.groups.map((g) => (g.key === key && memes(g) ? { ...g, relire: false, info: lu?.info ?? g.info, views: { ...g.views, ...lu?.views } } : g)),
  };
}

/** Deux groupes que la deuxième lecture prend pour le même vêtement. */
export interface Doublon {
  de: string;
  vers: string;
  confidence: number;
}

/**
 * Réunit ce que la deuxième lecture a reconnu avec assez de certitude, sauf ce que la
 * personne a déjà rangé ou numéroté elle-même : là, on ne fait que proposer.
 */
export function reunirDoublons(state: GroupingState, doublons: Doublon[]): { state: GroupingState; faits: Doublon[] } {
  const faits: Doublon[] = [];
  let suite = state;
  for (const d of doublons) {
    const de = suite.groups.find((g) => g.key === d.de);
    const vers = suite.groups.find((g) => g.key === d.vers);
    if (!de || !vers || de.touche || de.numero || de.targetItemId || vers.touche) continue;
    // Une photo seule est presque toujours oubliée ; deux vêtements complets demandent bien plus de certitude.
    if (d.confidence < (de.photoIds.length === 1 ? 0.7 : 0.9)) continue;
    suite = mergeInto(suite, d.de, d.vers);
    suite = { ...suite, groups: suite.groups.map((g) => (g.key === d.vers ? { ...principaleDabord(g), touche: false, confidence: 0.6, notes: [A_VERIFIER] } : g)) };
    faits.push(d);
  }
  return { state: suite, faits };
}

/** La première photo est celle de l'annonce : le vêtement entier, jamais une étiquette s'il y a mieux. */
export function principaleDabord<G extends Pick<EditableGroup, "photoIds" | "views">>(g: G): G {
  const entier = (id: string) => ["ensemble", "porte"].includes(g.views?.[id] ?? "");
  const id = g.photoIds.find(entier);
  return !id || entier(g.photoIds[0]) ? g : { ...g, photoIds: [id, ...g.photoIds.filter((x) => x !== id)] };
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
    return { trash, groups: [...state.groups, nouveau(state, [photoId])] };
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

/** Séance rangée de nouveau : chaque numéro déjà tapé suit la photo principale de son vêtement. */
export function reprendreNumeros(avant: EditableGroup[], apres: EditableGroup[]): EditableGroup[] {
  const pris = new Map<string, string>();
  for (const g of avant) {
    const suite = g.numero ? apres.find((x) => x.photoIds.includes(g.photoIds[0])) : undefined;
    if (suite && !pris.has(suite.key)) pris.set(suite.key, g.numero!);
  }
  return apres.map((g) => (pris.has(g.key) ? { ...g, numero: pris.get(g.key) } : g));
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
  for (const id of photoIds) next = withoutPhoto(next, id, true);
  const group = nouveau(state, photoIds);
  const groups = [...next.groups];
  // Après le groupe d'origine s'il existe encore, sinon à sa place, sinon à la fin.
  const origin = at >= 0 ? state.groups[at].key : null;
  const pos = origin ? groups.findIndex((g) => g.key === origin) : -1;
  groups.splice(pos >= 0 ? pos + 1 : at >= 0 ? Math.min(at, groups.length) : groups.length, 0, group);
  return { ...next, groups };
}
