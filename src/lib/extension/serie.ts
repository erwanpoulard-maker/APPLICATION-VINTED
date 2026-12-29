/** Une série de brouillons, telle que l'extension la garde (voir pli-bridge.js). */
export interface SerieVinted {
  id: string;
  codes: string[];
  total: number;
  index: number;
  stopped: boolean;
  pauseSec?: number;
}

/** Un article de la série : son code pour le retrouver, son titre pour le nommer. */
export interface ASerier {
  code: string;
  titre: string;
}

const MA_SERIE = "pli-serie-brouillons";
const CET_ONGLET = "pli-serie-onglet";
const NOMS = "pli-serie-noms";
const PAUSE = "pli-serie-pause";

/** Pause fixe entre deux brouillons : choisie dans Vendia, affichée en compte à rebours dans Vinted. */
export const PAUSES: [number, string][] = [
  [0, "aucune pause"],
  [30, "30 secondes"],
  [60, "1 minute"],
  [90, "1 minute 30"],
  [120, "2 minutes"],
  [180, "3 minutes"],
  [300, "5 minutes"],
];
export const PAUSE_DEFAUT = 90;
export const direPause = (sec: number) => PAUSES.find(([s]) => s === sec)?.[1] ?? `${sec} s`;

export function lirePause(): number {
  // Rien de choisi (null) n'est pas « aucune pause » (0).
  const brut = localStorage.getItem(PAUSE);
  const v = brut === null ? NaN : Number(brut);
  return PAUSES.some(([s]) => s === v) ? v : PAUSE_DEFAUT;
}
export const garderPause = (sec: number) => localStorage.setItem(PAUSE, String(sec));

/** La série lancée depuis Vendia sur cet ordinateur (une série inconnue n'est pas à nous). */
export const lireMaSerie = () => localStorage.getItem(MA_SERIE);
/** La série que cet onglet nourrissait, même après un rechargement de la page. */
export const lireSerieDeLOnglet = () => sessionStorage.getItem(CET_ONGLET);
/** Le titre de chaque article de la série : l'extension ne garde que les codes, qui ne disent rien à la personne. */
export function lireNoms(): ReadonlyMap<string, string> {
  try {
    return new Map(JSON.parse(localStorage.getItem(NOMS) ?? "[]") as [string, string][]);
  } catch {
    return new Map();
  }
}
export function garderMaSerie(id: string, noms: ReadonlyMap<string, string>) {
  localStorage.setItem(MA_SERIE, id);
  localStorage.setItem(NOMS, JSON.stringify([...noms]));
  sessionStorage.setItem(CET_ONGLET, id);
}
export function oublierMaSerie() {
  localStorage.removeItem(MA_SERIE);
  localStorage.removeItem(NOMS);
  sessionStorage.removeItem(CET_ONGLET);
}
export const nouvelIdDeSerie = () => Math.random().toString(36).slice(2, 10);
