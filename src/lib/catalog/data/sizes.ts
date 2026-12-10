/**
 * Systèmes de tailles, tels que Vinted les propose.
 *
 * Fichier de DONNÉES : pour corriger ou ajouter une taille, modifiez la liste,
 * rien d'autre à toucher. Ordre = ordre d'affichage.
 *
 * Sources :
 * - jeans W/FR : captures Vinted de l'utilisateur (déc. 2026), W23 | FR 32 → W54 | FR 64 ;
 * - homme XS → 8XL : guide des tailles public de Vinted (help/515) ;
 * - pointures homme 38 → 52 : guide public de Vinted (help/511) ;
 * - le reste (femme, enfant, costumes, soutiens-gorge) : grilles publiques
 *   habituelles de Vinted, à confirmer avec d'autres captures.
 */

export type SizeSystem =
  | "femme_lettres"
  | "homme_lettres"
  | "jeans"
  | "homme_costume"
  | "chaussures_femme"
  | "chaussures_homme"
  | "chaussures_enfant"
  | "enfant_age"
  | "bebe_age"
  | "soutien_gorge"
  | "taille_unique";

export interface SizeSystemData {
  label: string;
  /** Valeur enregistrée sur la fiche (et reprise dans le titre). */
  sizes: string[];
  /** Libellé affiché quand il diffère de la valeur (ex. jeans : « W32 | FR 42 » comme sur Vinted). */
  display?: Record<string, string>;
}

const range = (from: number, to: number, step = 1) => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);
const half = (n: number) => (Number.isInteger(n) ? String(n) : `${Math.floor(n)},5`);

/** Jeans (et pantalons homme) : W → FR, exactement comme sur Vinted. */
export const JEANS_W_FR: { w: number; fr: number }[] = [
  { w: 23, fr: 32 },
  { w: 24, fr: 34 },
  { w: 25, fr: 34 },
  { w: 26, fr: 36 },
  { w: 27, fr: 36 },
  { w: 28, fr: 38 },
  { w: 29, fr: 38 },
  { w: 30, fr: 40 },
  { w: 31, fr: 40 },
  { w: 32, fr: 42 },
  { w: 33, fr: 42 },
  { w: 34, fr: 44 },
  { w: 35, fr: 44 },
  { w: 36, fr: 46 },
  { w: 38, fr: 48 },
  { w: 40, fr: 50 },
  { w: 42, fr: 52 },
  { w: 44, fr: 54 },
  { w: 46, fr: 56 },
  { w: 48, fr: 58 },
  { w: 50, fr: 60 },
  { w: 52, fr: 62 },
  { w: 54, fr: 64 },
];

/** Valeur enregistrée pour un jean : « W32 - 42FR » (même forme que le barème des jeans). */
export const jeanValue = (w: number, fr: number) => `W${w} - ${fr}FR`;

const BRA_BANDS = range(70, 115, 5);
const BRA_CUPS = ["A", "B", "C", "D", "E", "F", "G"];

export const SIZE_SYSTEMS: Record<SizeSystem, SizeSystemData> = {
  femme_lettres: {
    label: "Tailles femme",
    sizes: [
      "XXXS / 30 / 2",
      "XXS / 32 / 4",
      "XS / 34 / 6",
      "S / 36 / 8",
      "M / 38 / 10",
      "L / 40 / 12",
      "XL / 42 / 14",
      "XXL / 44 / 16",
      "XXXL / 46 / 18",
      "4XL / 48 / 20",
      "5XL / 50 / 22",
      "6XL / 52 / 24",
      "7XL / 54 / 26",
      "8XL / 56 / 28",
      "9XL / 58 / 30",
      "Taille unique",
    ],
  },
  homme_lettres: {
    label: "Tailles homme",
    sizes: ["XS", "S", "M", "L", "XL", "XXL", "XXXL", "4XL", "5XL", "6XL", "7XL", "8XL", "Taille unique"],
  },
  jeans: {
    label: "Tailles jeans (W | FR)",
    sizes: [...JEANS_W_FR.map((r) => jeanValue(r.w, r.fr)), "Taille unique"],
    display: Object.fromEntries(JEANS_W_FR.map((r) => [jeanValue(r.w, r.fr), `W${r.w} | FR ${r.fr}`])),
  },
  homme_costume: {
    label: "Costumes homme",
    sizes: ["XS / 44", "S / 46", "M / 48", "L / 50", "XL / 52", "XXL / 54", "XXXL / 56", "4XL / 58", "5XL / 60", "6XL / 62", "7XL / 64"],
  },
  chaussures_femme: { label: "Pointures femme", sizes: range(34, 43, 0.5).map(half) },
  chaussures_homme: { label: "Pointures homme", sizes: [...range(38, 49, 0.5).map(half), "50", "51", "52"] },
  chaussures_enfant: { label: "Pointures enfant", sizes: range(15, 39).map(String) },
  enfant_age: {
    label: "Tailles enfant",
    sizes: [
      "Prématuré",
      "Naissance / 50 cm",
      "1 mois / 56 cm",
      "3 mois / 62 cm",
      "6 mois / 68 cm",
      "9 mois / 74 cm",
      "12 mois / 80 cm",
      "18 mois / 86 cm",
      "24 mois / 92 cm",
      "3 ans / 98 cm",
      "4 ans / 104 cm",
      "5 ans / 110 cm",
      "6 ans / 116 cm",
      "7 ans / 122 cm",
      "8 ans / 128 cm",
      "9 ans / 134 cm",
      "10 ans / 140 cm",
      "11 ans / 146 cm",
      "12 ans / 152 cm",
      "13 ans / 158 cm",
      "14 ans / 164 cm",
      "15 ans / 170 cm",
      "16 ans / 176 cm",
      "Taille unique",
    ],
  },
  bebe_age: {
    label: "Tailles bébé",
    sizes: [
      "Prématuré",
      "Naissance / 50 cm",
      "1 mois / 56 cm",
      "3 mois / 62 cm",
      "6 mois / 68 cm",
      "9 mois / 74 cm",
      "12 mois / 80 cm",
      "18 mois / 86 cm",
      "24 mois / 92 cm",
      "3 ans / 98 cm",
    ],
  },
  soutien_gorge: {
    label: "Soutiens-gorge",
    sizes: BRA_BANDS.flatMap((b) => BRA_CUPS.map((c) => `${b}${c}`)),
  },
  taille_unique: { label: "Taille unique", sizes: ["Taille unique"] },
};

/** Libellé à afficher pour une valeur de taille (identique à la valeur sauf exception). */
export function sizeDisplay(system: SizeSystem | null | undefined, value: string): string {
  return (system && SIZE_SYSTEMS[system].display?.[value]) ?? value;
}
