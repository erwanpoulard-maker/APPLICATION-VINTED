import { compter, compteVide, type Compte } from "./benefice";

/**
 * L'argent : rentabilité des lots fournisseur, livre des recettes, registre
 * des achats. Montants en centimes. Information seulement : ne remplace pas
 * un comptable.
 */

// ---------- Lots fournisseur ----------

export interface LotItem {
  status: string;
  purchaseCents: number | null;
  saleCents: number | null;
  /** Frais et envoi payés sur la vente. */
  feesCents?: number;
}

export interface LotStats {
  count: number;
  sold: number;
  inStock: number;
  revenue: number;
  /** Coût retenu : le prix total du lot s'il est saisi, sinon la somme des prix d'achat. */
  cost: number;
  /** Frais et envois payés sur les ventes du lot. */
  fees: number;
  profit: number;
  /** Part du coût déjà rentrée (100 % = lot remboursé). */
  recoveredPct: number | null;
}

const SOLD = new Set(["vendu", "expedie", "termine"]);

export function lotStats(totalCostCents: number | null, items: LotItem[]): LotStats {
  const sold = items.filter((i) => SOLD.has(i.status));
  const revenue = sold.reduce((s, i) => s + (i.saleCents ?? 0), 0);
  const fees = sold.reduce((s, i) => s + (i.feesCents ?? 0), 0);
  const cost = totalCostCents ?? items.reduce((s, i) => s + (i.purchaseCents ?? 0), 0);
  return {
    count: items.length,
    sold: sold.length,
    inStock: items.filter((i) => !SOLD.has(i.status) && i.status !== "retire").length,
    revenue,
    cost,
    fees,
    profit: revenue - cost - fees,
    recoveredPct: cost > 0 ? Math.round(((revenue - fees) / cost) * 100) : null,
  };
}

/** Répartit un coût total en parts égales, au centime près (le reste va aux premières). */
export function splitCost(totalCents: number, n: number): number[] {
  if (n <= 0) return [];
  const base = Math.floor(totalCents / n);
  const rest = totalCents - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < rest ? 1 : 0));
}

/**
 * Numéros d'articles tapés à la main : « A-0010 à A-0015, A-0020 »,
 * « 10-15 20 », « 10 à 12 ». Renvoie les numéros (entiers), sans doublon.
 */
export function parseItemNumbers(input: string): number[] {
  const out = new Set<number>();
  const text = input.replace(/[A-Za-z]+-?(?=\d)/g, "").replace(/\s+(?:à|a|au)\s+/gi, "-");
  for (const part of text.split(/[\s,;]+/)) {
    const m = /^(\d{1,6})(?:-(\d{1,6}))?$/.exec(part.trim());
    if (!m) continue;
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : a;
    const [lo, hi] = a <= b ? [a, b] : [b, a];
    if (hi - lo > 2000) continue;
    for (let n = lo; n <= hi; n++) out.add(n);
  }
  return [...out].sort((x, y) => x - y);
}

// ---------- Livre des recettes ----------

export interface SaleRow {
  soldAt: string;
  code: string;
  title: string | null;
  buyer: string | null;
  payment: string;
  amountCents: number;
  purchaseCents: number | null;
  /** Emballage, mise en avant… */
  feesCents: number;
  /** Envoi payé par le vendeur (0 quand l'acheteur paie le port). */
  shippingCents: number;
}

/** Clé de mois AAAA-MM dans le fuseau du compte. */
export function monthKey(iso: string, timeZone = "Europe/Paris"): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit" }).format(new Date(iso)).slice(0, 7);
}

export function dayKey(iso: string | number, timeZone = "Europe/Paris"): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
}

export interface MonthTotal extends Compte {
  month: string;
}

export function totalsByMonth(sales: SaleRow[]): MonthTotal[] {
  const map = new Map<string, MonthTotal>();
  for (const s of sales) {
    const k = monthKey(s.soldAt);
    const t = map.get(k) ?? { month: k, ...compteVide() };
    compter(t, { ...s, saleCents: s.amountCents });
    map.set(k, t);
  }
  return [...map.values()].sort((a, b) => b.month.localeCompare(a.month));
}

/** Seuils DAC7 : Vinted transmet vos ventes au fisc dès 30 ventes OU 2 000 € dans l'année. */
export const DAC7 = { sales: 30, amountCents: 200_000 };

export function dac7Progress(sales: SaleRow[]) {
  const amount = sales.reduce((s, r) => s + r.amountCents, 0);
  return { count: sales.length, amount, reached: sales.length >= DAC7.sales || amount >= DAC7.amountCents };
}

// ---------- Export (tableur français : point-virgule, virgule décimale) ----------

/**
 * Un texte qui commence par = + - @ serait exécuté comme une formule par Excel (un pseudo d'acheteur
 * ou un titre venu d'ailleurs, par exemple) : l'apostrophe le garde en texte. Les montants négatifs restent des nombres.
 */
const FORMULA = /^[=+\-@\t\r]/;
const AMOUNT = /^-?\d+(,\d+)?$/;

const cell = (v: string | number | null | undefined) => {
  const raw = v == null ? "" : String(v);
  const s = typeof v === "string" && FORMULA.test(raw) && !AMOUNT.test(raw) ? `'${raw}` : raw;
  return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const euros = (c: number | null) => (c == null ? "" : (c / 100).toFixed(2).replace(".", ","));

export function toCsv(rows: (string | number | null | undefined)[][]): string {
  // BOM : Excel lit les accents correctement.
  return "﻿" + rows.map((r) => r.map(cell).join(";")).join("\r\n") + "\r\n";
}

export function recettesCsv(sales: SaleRow[]): string {
  const sorted = [...sales].sort((a, b) => a.soldAt.localeCompare(b.soldAt));
  return toCsv([
    ["Date", "Référence", "Nature de la vente", "Client", "Mode de règlement", "Montant (€)"],
    ...sorted.map((s) => [dayKey(s.soldAt).split("-").reverse().join("/"), s.code, s.title ?? "", s.buyer ?? "", s.payment, euros(s.amountCents)]),
  ]);
}

export interface PurchaseRow {
  date: string | null;
  reference: string;
  label: string;
  supplier: string | null;
  amountCents: number | null;
}

export function achatsCsv(rows: PurchaseRow[]): string {
  const sorted = [...rows].sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""));
  return toCsv([
    ["Date", "Référence", "Nature de l'achat", "Fournisseur", "Montant (€)"],
    ...sorted.map((r) => [r.date ? r.date.split("-").reverse().join("/") : "", r.reference, r.label, r.supplier ?? "", euros(r.amountCents)]),
  ]);
}
