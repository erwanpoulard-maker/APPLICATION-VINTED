"use client";

import Link from "next/link";
import type { ExtensionState } from "./use-extension";

/** Ce geste a besoin de l'extension : dit pourquoi il ne marche pas ici, et quoi faire. Rien si tout va bien. */
export function BesoinExtension({ ext, geste, ici }: { ext: ExtensionState; geste: string; ici?: string }) {
  if (ext.kind === "ok" || ext.kind === "checking") return null;
  const page = (texte: string) => (
    <Link href="/extension" className="font-bold">
      {texte}
    </Link>
  );
  return (
    <p className="ds-note">
      {ext.kind === "phone" ? (
        <>
          {geste} se fait sur votre PC, dans Chrome. {ici}
        </>
      ) : ext.kind === "browser" ? (
        <>{geste} demande Chrome ou Edge sur votre PC.</>
      ) : ext.kind === "missing" ? (
        <>
          {geste} passe par l’extension Vendia. {page("L’installer, une seule fois")}.
        </>
      ) : (
        <>
          {geste} demande la version {ext.expected} de l’extension (vous avez la {ext.version}). {page("La mettre à jour")}, puis rechargez cette page.
        </>
      )}
    </p>
  );
}
