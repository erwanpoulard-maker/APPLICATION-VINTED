"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "./cn";

/** Un petit menu : il s'ouvre au clic et se ferme quand on choisit, qu'on clique ailleurs, ou avec Échap. */
export function Menu({ nom, children, ici, className, bouton, cote = "gauche" }: { nom: ReactNode; children: ReactNode; ici?: boolean; className?: string; bouton?: string; cote?: "gauche" | "droite" }) {
  const boite = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const ailleurs = (e: MouseEvent) => {
      if (boite.current?.open && !e.composedPath().includes(boite.current)) boite.current.open = false;
    };
    const echap = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !boite.current?.open) return;
      boite.current.open = false;
      boite.current.querySelector("summary")?.focus();
    };
    document.addEventListener("click", ailleurs);
    document.addEventListener("keydown", echap);
    return () => {
      document.removeEventListener("click", ailleurs);
      document.removeEventListener("keydown", echap);
    };
  }, []);
  return (
    <details ref={boite} className={cn("relative", className)} data-la={ici || undefined}>
      <summary className={bouton}>{nom}</summary>
      <div
        className={cn("rv-menu", cote === "droite" ? "right-0" : "left-0")}
        onClick={(e) => {
          if (boite.current && (e.target as Element).closest("a, button")) boite.current.open = false;
        }}
      >
        {children}
      </div>
    </details>
  );
}
