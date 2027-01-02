import { comparerNumeros } from "@/lib/domain/numero";
import type { Piece } from "./piece";

/**
 * Les articles se rangent par jour d'ajout : une séance photo reste ensemble,
 * et les articles du jour ne se mélangent pas aux anciens.
 */
const CLE = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" });
const LONG = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
const LONG_AN = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" });
const minuit = (jour: string) => Date.parse(`${jour}T00:00:00Z`);

/** Le jour d'une date, à l'heure de Paris : « 2026-12-28 ». */
export const jourDe = (date: string | number): string => CLE.format(new Date(date));

/** Le jour où l'on est. À n'appeler qu'une fois les données lues : la page dépend alors de l'heure. */
export const jourCourant = (): string => jourDe(Date.now());

/** « Aujourd’hui », « Hier », « Samedi 26 décembre » ; l'année n'est dite que si elle a changé. */
export function direJour(jour: string, aujourdhui: string): string {
  const ecart = Math.round((minuit(aujourdhui) - minuit(jour)) / 86_400_000);
  if (ecart === 0) return "Aujourd’hui";
  if (ecart === 1) return "Hier";
  const texte = (jour.slice(0, 4) === aujourdhui.slice(0, 4) ? LONG : LONG_AN).format(minuit(jour));
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}

/** « aujourd’hui », « hier », « il y a 16 jours ». */
export function direDepuis(jour: string, aujourdhui: string): string {
  const ecart = Math.round((minuit(aujourdhui) - minuit(jour)) / 86_400_000);
  return ecart <= 0 ? "aujourd’hui" : ecart === 1 ? "hier" : `il y a ${ecart} jours`;
}

/** Le mois d'à côté : « 2026-12 » et +1 donnent « 2027-01 ». */
export const moisVoisin = (mois: string, pas: number): string =>
  new Date(Date.UTC(Number(mois.slice(0, 4)), Number(mois.slice(5)) - 1 + pas, 1)).toISOString().slice(0, 7);

const HEURE = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", hour: "2-digit", hourCycle: "h23" });

/** Minuit à Paris ce jour-là, en heure universelle : pour compter « aujourd'hui » ou « ce mois-ci » dans la base. */
export const minuitA = (jour: string): string => new Date(minuit(jour) - Number(HEURE.format(minuit(jour))) * 3_600_000).toISOString();

type Datee = Pick<Piece, "jour" | "n">;

/** Du jour le plus récent au plus ancien ; dans une journée, l'ordre des photos. */
export function parJour<P extends Datee>(pieces: readonly P[]): { jour: string; pieces: P[] }[] {
  const jours = new Map<string, P[]>();
  for (const p of pieces) jours.set(p.jour, [...(jours.get(p.jour) ?? []), p]);
  return [...jours].sort(([a], [b]) => b.localeCompare(a)).map(([jour, l]) => ({ jour, pieces: l.sort((a, b) => a.n - b.n) }));
}

export type Tri = "jour" | "numero";

/** L'ordre du tableau : une séance après l'autre, ou d'un seul tenant par numéro (les articles sans numéro à la fin). */
export function ranger<P extends Datee & Pick<Piece, "numero">>(pieces: readonly P[], tri: Tri): { jour: string | null; pieces: P[] }[] {
  if (tri === "jour") return parJour(pieces);
  const n = (p: P) => p.numero ?? "";
  return [{ jour: null, pieces: [...pieces].sort((a, b) => (n(a) && n(b) ? comparerNumeros(n(a), n(b)) : n(a) ? -1 : n(b) ? 1 : b.n - a.n)) }];
}
