"use client";

import { createContext, use, type ReactNode } from "react";

const Contexte = createContext<Promise<boolean> | null>(null);

/** Dit aux menus si le compte est celui du propriétaire de Vendia, sans retarder l'affichage de la page. */
export function AccesProvider({ interne, children }: { interne: Promise<boolean>; children: ReactNode }) {
  return <Contexte value={interne}>{children}</Contexte>;
}

/** À utiliser sous un <Suspense>. */
export function useInterne(): boolean {
  const interne = use(Contexte);
  return interne ? use(interne) : false;
}
