"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { usePathname } from "next/navigation";

/**
 * Une page ouverte depuis un lien commence en haut. Next ne remonte pas quand la page qui se charge tient
 * dans l'écran, puis le navigateur redescend à mesure qu'elle se remplit : on arrivait au milieu.
 * Avec « Précédent », on retrouve au contraire sa place dans la liste.
 */
export function EnHaut() {
  const pathname = usePathname();
  const avant = useRef(pathname);
  /** La page où « Précédent » ou « Suivant » vient de ramener. */
  const retour = useRef<string | null>(null);

  useEffect(() => {
    const noter = () => {
      retour.current = location.pathname;
    };
    window.addEventListener("popstate", noter);
    return () => window.removeEventListener("popstate", noter);
  }, []);

  useLayoutEffect(() => {
    if (avant.current === pathname) return;
    avant.current = pathname;
    if (retour.current !== pathname && !location.hash) window.scrollTo(0, 0);
    retour.current = null;
  }, [pathname]);

  return null;
}
