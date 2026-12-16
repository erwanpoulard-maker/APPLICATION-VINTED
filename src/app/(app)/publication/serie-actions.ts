"use server";

import { getItemByCode, getTextTemplates } from "@/lib/data/queries";
import { extensionListingFor } from "@/lib/extension/item-listing";

/**
 * Série de brouillons : l'annonce d'UN article, chargée au moment où l'extension
 * est prête à la remplir. Ne touche pas à Vinted.
 */
export async function loadVintedListing(code: string) {
  const [data, templates] = await Promise.all([getItemByCode(code), getTextTemplates()]);
  if (!data?.item) return null;
  return extensionListingFor(data, templates);
}
