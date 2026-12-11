"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Sur la fiche : flèches ← → pour passer à l'article précédent ou suivant. */
export function SheetKeys({ prev, next }: { prev: string | null; next: string | null }) {
  const router = useRouter();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable]")) return;
      // Une photo agrandie ou une fenêtre ouverte garde ses propres flèches.
      if (document.querySelector("dialog[open], [role='dialog'], [aria-modal='true']")) return;
      if (e.key === "ArrowLeft" && prev) router.push(`/articles/${prev}`);
      else if (e.key === "ArrowRight" && next) router.push(`/articles/${next}`);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, prev, next]);
  return null;
}
