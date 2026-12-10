"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Flèches ← → pour passer d'un article à l'autre, Échap pour fermer. */
export function PanelKeys({ prev, next, close }: { prev?: string; next?: string; close: string }) {
  const router = useRouter();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable]")) return;
      if (e.key === "ArrowLeft" && prev) router.push(prev, { scroll: false });
      else if (e.key === "ArrowRight" && next) router.push(next, { scroll: false });
      else if (e.key === "Escape") router.push(close, { scroll: false });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, prev, next, close]);
  return null;
}
