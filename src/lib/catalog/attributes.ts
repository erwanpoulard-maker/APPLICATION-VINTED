import { VINTED_COLORS } from "./data/colors";
import { slug } from "./data/categories";

export { VINTED_COLORS };

/** Couleurs proposées par Vinted, dans son ordre. */
export const COLORS = VINTED_COLORS.map((c) => c.name);

/** Vinted accepte deux couleurs au plus. */
export const MAX_COLORS = 2;

const norm = (s: string) => slug(s).replace(/_/g, " ");

/** « bleu marine » → « Marine », « gris chiné » → « Gris ». Null si rien ne correspond. */
export function vintedColor(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const t = norm(raw);
  if (!t) return null;
  // D'abord les correspondances exactes, puis les alias les plus longs (« bleu marine » avant « bleu »).
  const exact = VINTED_COLORS.find((c) => norm(c.name) === t || c.aliases?.some((a) => norm(a) === t));
  if (exact) return exact.name;
  const words = [...VINTED_COLORS.flatMap((c) => [norm(c.name), ...(c.aliases ?? []).map(norm)].map((w) => ({ w, name: c.name })))].sort((a, b) => b.w.length - a.w.length);
  return words.find(({ w }) => new RegExp(`\\b${w}\\b`).test(t))?.name ?? null;
}

/** Couleurs enregistrées (« Bleu, Blanc ») → liste ; les mots inconnus restent tels quels. */
export function splitColors(value: string | null | undefined): string[] {
  return (value ?? "")
    .split(/\s*(?:,|\/|\bet\b)\s*/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => vintedColor(s) ?? s)
    .filter((s, i, all) => all.indexOf(s) === i)
    .slice(0, MAX_COLORS);
}

/** Matières proposées par Vinted (saisie libre toujours possible). */
export const MATERIALS = [
  "Coton",
  "Polyester",
  "Laine",
  "Lin",
  "Soie",
  "Cuir",
  "Similicuir",
  "Denim",
  "Viscose",
  "Cachemire",
  "Nylon",
  "Élasthanne",
  "Acrylique",
  "Velours",
  "Velours côtelé",
  "Daim",
  "Satin",
  "Mohair",
  "Polaire",
  "Dentelle",
  "Tweed",
  "Mérinos",
  "Alpaga",
  "Modal",
  "Lyocell",
  "Bambou",
  "Toile",
  "Caoutchouc",
  "Fausse fourrure",
];
