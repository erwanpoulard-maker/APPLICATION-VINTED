import { z } from "zod";
import type { Page, ReadPage } from "./evaluate";

/**
 * Ce que l'extension envoie après avoir lu une page produit Temu (voir extension/temu-parse.js).
 * Tout est revérifié ici : tailles bornées, nombres entiers, textes courts.
 */
const variant = z.object({
  specs: z.record(z.string().max(40), z.string().max(60)).catch({}),
  available: z.boolean(),
  left: z.number().int().min(0).max(10_000_000).nullable().catch(null),
  priceCents: z.number().int().min(0).max(100_000_000).nullable().catch(null),
});

const readPage = z.object({
  ok: z.literal(true),
  removed: z.boolean().catch(false),
  available: z.boolean(),
  goodsId: z.string().max(24).nullable().catch(null),
  title: z.string().max(200).nullable().catch(null),
  priceCents: z.number().int().min(0).max(100_000_000).nullable().catch(null),
  variants: z.array(variant).max(400),
});

const failedPage = z.object({
  ok: z.literal(false),
  problem: z.enum(["verification", "connexion", "illisible", "reseau"]).catch("illisible"),
});

const pageSchema = z.discriminatedUnion("ok", [readPage, failedPage]);

const resultSchema = z.object({
  id: z.uuid(),
  at: z.number().int().positive(),
  page: pageSchema,
});

export interface StockResult {
  id: string;
  /** Moment de la lecture (millisecondes). */
  at: number;
  page: Page;
}

/** Les relevés valables d'un envoi de l'extension (les autres sont ignorés, pas tout l'envoi). */
export function parseResults(body: unknown): StockResult[] {
  const list = body && typeof body === "object" && Array.isArray((body as { results?: unknown }).results) ? (body as { results: unknown[] }).results : [];
  const out: StockResult[] = [];
  for (const raw of list.slice(0, 60)) {
    const r = resultSchema.safeParse(raw);
    if (r.success) out.push({ ...r.data, at: Math.min(r.data.at, Date.now()) });
  }
  return out;
}

/** Ce que Vendia garde de la page : de quoi afficher les tailles et leur disponibilité. */
export function snapshotOf(page: ReadPage, at: number) {
  return {
    at: new Date(at).toISOString(),
    available: page.available,
    removed: page.removed,
    title: page.title,
    priceCents: page.priceCents,
    variants: page.variants.slice(0, 250),
  };
}

export function readSnapshotVariants(raw: unknown): ReadPage["variants"] {
  const r = z.object({ variants: z.array(variant).max(400) }).safeParse(raw);
  return r.success ? r.data.variants : [];
}

/** La dernière page lue (rangée dans Vendia), pour recalculer l'état quand vous changez de taille. */
export function readSnapshotPage(raw: unknown): ReadPage | null {
  const r = z
    .object({
      available: z.boolean(),
      removed: z.boolean().catch(false),
      title: z.string().nullable().catch(null),
      priceCents: z.number().int().nullable().catch(null),
      variants: z.array(variant).max(400),
    })
    .safeParse(raw);
  return r.success ? { ok: true, goodsId: null, ...r.data } : null;
}
