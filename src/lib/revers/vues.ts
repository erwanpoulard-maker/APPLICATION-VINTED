import "server-only";

import { listItems } from "@/lib/data/queries";
import { pieceDe, type Piece } from "./piece";

/** Ce qu'il faut pour montrer un article en petit : son image et sa couleur. */
export type Vue = Pick<Piece, "champ" | "img" | "mini" | "aDetourer">;

/** Les articles d'une liste, avec leur vêtement détouré et leur couleur habituelle. */
export async function vuesParId(): Promise<Record<string, Vue>> {
  return Object.fromEntries(
    ((await listItems()) ?? []).map(pieceDe).map(({ id, champ, img, mini, aDetourer }) => [id, { champ, img, mini, aDetourer }]),
  );
}
