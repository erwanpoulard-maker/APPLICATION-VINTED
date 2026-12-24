import "server-only";

import { DEFAULT_MARGIN_SETTINGS } from "@/lib/sourcing/margin";
import { readSettings } from "@/lib/sourcing/store";

/** Frais habituels d'une vente (emballage), repris sur chaque nouvelle vente. Même réglage que « Trouver ». */
export async function fraisHabituels(): Promise<number> {
  return (await readSettings()).costPerSaleCents ?? DEFAULT_MARGIN_SETTINGS.costPerSaleCents;
}
