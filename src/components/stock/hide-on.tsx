"use client";

import { Suspense, type ReactNode } from "react";
import { usePathname } from "next/navigation";

function Inner({ path, children }: { path: string; children: ReactNode }) {
  return usePathname() === path ? null : children;
}

/** Affiche `children` partout, sauf sur la page `path` (où l'information est déjà en entier). */
export function HideOn({ path, children }: { path: string; children: ReactNode }) {
  return (
    <Suspense fallback={null}>
      <Inner path={path}>{children}</Inner>
    </Suspense>
  );
}
