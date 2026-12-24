/** Montants : toujours en centimes (entiers) dans la base, jamais de virgule flottante. */

const euro = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const euroRound = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });

export function formatCents(cents: number | null | undefined, opts: { round?: boolean } = {}): string {
  if (cents == null) return "—";
  if (opts.round && cents % 100 === 0) return euroRound.format(cents / 100);
  return euro.format(cents / 100);
}

/**
 * « 12,50 € », « 12.5 », « 1 234,00 », « 12 » → centimes.
 * Retourne null si la valeur n'est pas un montant lisible.
 */
export function parseEurosToCents(input: unknown): number | null {
  if (typeof input === "number") return Number.isFinite(input) && input >= 0 ? Math.round(input * 100) : null;
  if (typeof input !== "string") return null;
  let s = input.replace(/[€\s  ]|EUR|euros?/gi, "");
  if (s === "") return null;
  // « 1.234,50 » ou « 1,234.50 » : le dernier séparateur est la décimale.
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma > -1 && lastDot > -1) {
    const dec = lastComma > lastDot ? "," : ".";
    const thousands = dec === "," ? "." : ",";
    s = s.split(thousands).join("").replace(dec, ".");
  } else if (lastComma > -1) {
    s = s.replace(",", ".");
  }
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [int, frac = ""] = s.split(".");
  return Number(int) * 100 + Number(frac.padEnd(2, "0"));
}

/** Centimes → « 12,50 » pour pré-remplir un champ de saisie. */
export function formatCentsInput(cents: number | null | undefined): string | null {
  if (cents == null) return null;
  return (cents / 100).toFixed(2).replace(".", ",");
}

/** Comme formatCentsInput, sans les centimes quand le prix est rond : « 18 », « 12,50 ». */
export function formatCentsShort(cents: number | null | undefined): string {
  return (formatCentsInput(cents) ?? "").replace(/,00$/, "");
}
